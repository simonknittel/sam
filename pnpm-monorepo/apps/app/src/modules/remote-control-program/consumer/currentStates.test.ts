import {
  CapabilityId,
  ConnectorId,
  createCurrentStateChange,
  GameLocomotion,
  PLAYER_STATUS_CAPABILITY,
  StateReadAccess,
  type CurrentState,
  type CurrentStateChange,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import {
  applyCurrentStateSnapshot,
  applyDeliveredCurrentStates,
  CurrentStateStatus,
  EMPTY_CURRENT_STATE_STORE,
  getCurrentStateKey,
  getCurrentStateView,
  getNextAccessEnd,
  getServerClockOffsetMilliseconds,
  removeEndedAccess,
  type CurrentStateScope,
  type CurrentStateStore,
  type SnapshotRequest,
} from "./currentStates";

const OWNER_ID = "owner";
const OTHER_OWNER_ID = "other-owner";

const RECEIVED_AT = new Date("2026-11-29T18:00:00.000Z");

const SCOPE: CurrentStateScope = {
  ownerCitizenIds: [OWNER_ID, OTHER_OWNER_ID],
  capabilityIds: [CapabilityId.PlayerStatus, CapabilityId.WalletBalance],
};

const createPlayerStatus = (
  receivedAt: Date,
  ownerId = OWNER_ID,
): CurrentState => ({
  capability_id: CapabilityId.PlayerStatus,
  capability_version: PLAYER_STATUS_CAPABILITY.version,
  value: {
    vitals: null,
    vehicle: null,
    weapons: null,
    tracked_contract: null,
    last_life_event: null,
  },
  observed_at: receivedAt.toISOString(),
  game_environment: "LIVE",
  game_build: null,
  owner_id: ownerId,
  connector_id: ConnectorId.Grpc,
  received_at: receivedAt.toISOString(),
});

const createVitals = (heartRate: number) => ({
  health: { current: 100, maximum: 100 },
  oxygen: { current: 1, maximum: 1 },
  hunger: { current: 100, maximum: 100 },
  thirst: { current: 100, maximum: 100 },
  body_temperature: 36.5,
  heart_rate: heartRate,
  gravity: 1,
  pressure: 1,
  intoxication_level: 0,
  locomotion: GameLocomotion.Seated,
  crew_role: 1,
  seat_name: null,
  outside_temperature: 21,
  has_breathable_air: true,
  ambient_radiation_rate: 0,
  player_name: "TestPilot",
  operator_mode: null,
  crime_stat: 0,
});

const millisecondsAfter = (date: Date, milliseconds: number) =>
  new Date(date.getTime() + milliseconds);

/** The store after a delivery */
const deliver = (
  store: CurrentStateStore,
  states: CurrentState[],
  scope = SCOPE,
) => applyDeliveredCurrentStates(store, { states, changes: [] }, scope).store;

/** The store after the changes of the relay */
const deliverChanges = (
  store: CurrentStateStore,
  changes: CurrentStateChange[],
) => applyDeliveredCurrentStates(store, { states: [], changes }, SCOPE).store;

const KEY = getCurrentStateKey(OWNER_ID, CapabilityId.PlayerStatus);

/** A request without a change during the request and without a clock offset */
const REQUEST: SnapshotRequest = {
  changedKeys: new Set(),
  accessEndOffsetMilliseconds: 0,
};

const viewOf = (
  store: Parameters<typeof getCurrentStateView>[0],
  now: Date,
  hasProblem = false,
) =>
  getCurrentStateView(store, OWNER_ID, CapabilityId.PlayerStatus, {
    now,
    hasProblem,
  });

/** A snapshot with access to the ship status of the owner */
const readGranted = (
  store: CurrentStateStore,
  state: CurrentState | null,
  request: SnapshotRequest = REQUEST,
) =>
  applyCurrentStateSnapshot(
    store,
    [
      {
        ownerId: OWNER_ID,
        capabilityId: CapabilityId.PlayerStatus,
        access: StateReadAccess.Granted,
        state,
        accessEndsAt: null,
      },
    ],
    SCOPE,
    request,
  );

/** The store after the snapshot */
const applyGranted = (
  ...parameters: Parameters<typeof readGranted>
): CurrentStateStore => readGranted(...parameters).store;

describe("the stale state", () => {
  const store = deliver(EMPTY_CURRENT_STATE_STORE, [
    createPlayerStatus(RECEIVED_AT),
  ]);

  test.each([
    { age: 0, expected: CurrentStateStatus.Current },
    {
      age: PLAYER_STATUS_CAPABILITY.staleAfterMilliseconds,
      expected: CurrentStateStatus.Current,
    },
    {
      age: PLAYER_STATUS_CAPABILITY.staleAfterMilliseconds + 1,
      expected: CurrentStateStatus.Stale,
    },
  ])("an age of $age ms", ({ age, expected }) => {
    expect(viewOf(store, millisecondsAfter(RECEIVED_AT, age)).status).toBe(
      expected,
    );
  });

  test.each([
    { clock: "behind", clockErrorMilliseconds: -600_000 },
    { clock: "ahead", clockErrorMilliseconds: 600_000 },
  ])(
    "uses the time of SAM with a browser clock that is 10 minutes $clock",
    ({ clockErrorMilliseconds }) => {
      // A snapshot 1 second after the arrival, with a round trip of 200 ms
      const requestedAt =
        RECEIVED_AT.getTime() + 1_000 + clockErrorMilliseconds - 100;
      const offset = getServerClockOffsetMilliseconds(
        millisecondsAfter(RECEIVED_AT, 1_000),
        requestedAt,
        requestedAt + 200,
      );
      expect(offset).toBe(-clockErrorMilliseconds);

      const browserNow = RECEIVED_AT.getTime() + 2_000 + clockErrorMilliseconds;
      expect(viewOf(store, new Date(browserNow + offset)).status).toBe(
        CurrentStateStatus.Current,
      );
    },
  );
});

describe("the status without a value", () => {
  test.each([
    {
      name: "before the first snapshot",
      hasProblem: false,
      expected: CurrentStateStatus.Loading,
    },
    {
      name: "with a problem of the consumer",
      hasProblem: true,
      expected: CurrentStateStatus.Unavailable,
    },
  ])("$name", ({ hasProblem, expected }) => {
    expect(viewOf(EMPTY_CURRENT_STATE_STORE, RECEIVED_AT, hasProblem)).toEqual({
      status: expected,
      state: null,
    });
  });

  test("a snapshot with access and without a state gives no value", () => {
    const store = applyGranted(EMPTY_CURRENT_STATE_STORE, null);

    expect(viewOf(store, RECEIVED_AT).status).toBe(CurrentStateStatus.NoValue);
  });
});

describe("the merge of the snapshots and the deliveries", () => {
  const olderState = createPlayerStatus(RECEIVED_AT);
  const newerState = createPlayerStatus(millisecondsAfter(RECEIVED_AT, 2_000));

  test("a snapshot with access and without a value removes the old value", () => {
    // For example a revoked live grant next to a history grant, or a value outside of the live window
    const delivered = deliver(EMPTY_CURRENT_STATE_STORE, [newerState]);
    const { store, hasUnconfirmedState } = readGranted(delivered, null);

    expect(viewOf(store, RECEIVED_AT).status).toBe(CurrentStateStatus.NoValue);
    expect(hasUnconfirmedState).toBe(false);
  });

  test("a value delivered during the request stays also without a value in the snapshot, until the next one", () => {
    const delivered = deliver(EMPTY_CURRENT_STATE_STORE, [newerState]);
    const { store, hasUnconfirmedState } = readGranted(delivered, null, {
      ...REQUEST,
      changedKeys: new Set([KEY]),
    });

    expect(viewOf(store, RECEIVED_AT).state).toBe(newerState);
    expect(hasUnconfirmedState).toBe(true);
  });

  test("a snapshot does not replace a value with a newer observation, also when its value arrived later", () => {
    const store = deliver(EMPTY_CURRENT_STATE_STORE, [newerState]);
    // The history lane brings the older observation after the live lane
    const lateState: CurrentState = {
      ...olderState,
      received_at: millisecondsAfter(RECEIVED_AT, 10_000).toISOString(),
    };

    expect(viewOf(applyGranted(store, lateState), RECEIVED_AT).state).toBe(
      newerState,
    );
  });

  test("a snapshot without access removes the value, and a later delivery stays out", () => {
    const delivered = deliver(EMPTY_CURRENT_STATE_STORE, [newerState]);
    const store = applyCurrentStateSnapshot(
      delivered,
      [
        {
          ownerId: OWNER_ID,
          capabilityId: CapabilityId.PlayerStatus,
          access: StateReadAccess.NotShared,
          state: null,
          accessEndsAt: null,
        },
      ],
      SCOPE,
      REQUEST,
    ).store;

    expect(viewOf(store, RECEIVED_AT)).toEqual({
      status: CurrentStateStatus.NotShared,
      state: null,
    });

    // A late delivery stays out until a snapshot gives the access again
    const lateChange = createCurrentStateChange(olderState, newerState)!;
    for (const delivery of [
      { states: [newerState], changes: [] },
      { states: [], changes: [lateChange] },
    ])
      expect(applyDeliveredCurrentStates(store, delivery, SCOPE)).toEqual({
        store,
        isSnapshotNecessary: true,
      });
  });

  test("an older delivery does not replace the shown value", () => {
    const store = deliver(EMPTY_CURRENT_STATE_STORE, [newerState]);

    expect(viewOf(deliver(store, [olderState]), RECEIVED_AT).state).toBe(
      newerState,
    );
  });

  test("a delivery outside of the scope changes nothing", () => {
    const store = deliver(
      EMPTY_CURRENT_STATE_STORE,
      [
        createPlayerStatus(RECEIVED_AT, "unknown-owner"),
        createPlayerStatus(RECEIVED_AT),
      ],
      { ...SCOPE, capabilityIds: [CapabilityId.WalletBalance] },
    );

    expect(store).toBe(EMPTY_CURRENT_STATE_STORE);
  });
});

describe("the changes of the relay", () => {
  /** The same player over the time, with a different heart rate */
  const createState = (
    heartRate: number,
    milliseconds: number,
  ): CurrentState => {
    const observedAt = millisecondsAfter(RECEIVED_AT, milliseconds);

    return {
      ...createPlayerStatus(observedAt),
      capability_id: CapabilityId.PlayerStatus,
      capability_version: PLAYER_STATUS_CAPABILITY.version,
      value: {
        vitals: createVitals(heartRate),
        vehicle: null,
        weapons: null,
        tracked_contract: null,
        last_life_event: null,
      },
    };
  };

  const first = createState(70, 0);
  const second = createState(80, 250);
  const third = createState(90, 500);
  const last = createState(100, 750);
  const getChange = (base: CurrentState, next: CurrentState) =>
    createCurrentStateChange(base, next)!;
  const start = deliver(EMPTY_CURRENT_STATE_STORE, [first]);
  const getState = (store: CurrentStateStore) =>
    viewOf(store, RECEIVED_AT).state;
  /** A part of the value that is the same in all states */
  const getHealth = (store: CurrentStateStore) =>
    getState(store)?.value.vitals?.health;

  test("a change gives the new value and keeps the objects of the unchanged parts and owners", () => {
    const otherKey = getCurrentStateKey(
      OTHER_OWNER_ID,
      CapabilityId.PlayerStatus,
    );
    const store = deliver(start, [
      createPlayerStatus(RECEIVED_AT, OTHER_OWNER_ID),
    ]);
    const nextStore = deliverChanges(store, [getChange(first, second)]);

    expect(getState(nextStore)).toEqual(second);
    expect(getHealth(nextStore)).toBe(getHealth(store));
    expect(nextStore.get(otherKey)).toBe(store.get(otherKey));
  });

  test("a full state with the same parts keeps their objects", () => {
    const store = deliver(start, [structuredClone(second)]);

    expect(getState(store)).toEqual(second);
    expect(getHealth(store)).toBe(getHealth(start));
  });

  test("after a lost change, the last value stays until the next full state", () => {
    const afterLoss = deliverChanges(start, [getChange(second, third)]);
    expect(afterLoss).toBe(start);

    const corrected = deliver(afterLoss, [third]);
    expect(
      getState(deliverChanges(corrected, [getChange(third, last)])),
    ).toEqual(last);
  });

  test("a repeated change, a late change and a repeated state change nothing", () => {
    const store = deliverChanges(start, [
      getChange(first, second),
      getChange(second, third),
    ]);

    expect(
      deliverChanges(store, [
        getChange(second, third),
        getChange(first, second),
      ]),
    ).toBe(store);
    expect(deliver(store, [structuredClone(third)])).toBe(store);
  });

  test("a change applies to the last full state, also when the restarted relay gives it an older time", () => {
    const store = deliver(deliver(start, [third]), [second]);
    expect(getState(store)).toEqual(third);

    expect(getState(deliverChanges(store, [getChange(second, last)]))).toEqual(
      last,
    );
  });

  test("a change before the first full state changes nothing, also after a snapshot", () => {
    const store = applyGranted(EMPTY_CURRENT_STATE_STORE, first);

    expect(deliverChanges(store, [getChange(second, third)])).toBe(store);
  });

  test("a change still applies after a snapshot with a newer or with an older value", () => {
    for (const snapshotState of [third, first]) {
      const store = applyGranted(
        deliver(EMPTY_CURRENT_STATE_STORE, [second]),
        snapshotState,
      );

      expect(
        getState(deliverChanges(store, [getChange(second, last)])),
      ).toEqual(last);
    }
  });

  test("no change applies after a snapshot without a value", () => {
    // For example a late delivery from before the revocation of a live grant next to a history grant
    const store = applyGranted(start, null);

    expect(deliverChanges(store, [getChange(first, second)])).toBe(store);
  });
});

test("the end of the access moves to the clock of the browser, and removes the value", () => {
  const accessEndsAt = millisecondsAfter(RECEIVED_AT, 60_000);
  // The clock of the browser at the answer is 5 seconds after the time of SAM in the answer
  const accessEndOffsetMilliseconds = 5_000;
  const snapshotStore = applyCurrentStateSnapshot(
    EMPTY_CURRENT_STATE_STORE,
    [
      {
        ownerId: OWNER_ID,
        capabilityId: CapabilityId.PlayerStatus,
        access: StateReadAccess.Granted,
        state: createPlayerStatus(RECEIVED_AT),
        accessEndsAt,
      },
      {
        ownerId: OTHER_OWNER_ID,
        capabilityId: CapabilityId.PlayerStatus,
        access: StateReadAccess.Granted,
        state: null,
        accessEndsAt: null,
      },
    ],
    SCOPE,
    { ...REQUEST, accessEndOffsetMilliseconds },
  ).store;
  // A delivery keeps the end
  const store = deliver(snapshotStore, [
    createPlayerStatus(millisecondsAfter(RECEIVED_AT, 1_000)),
  ]);
  const localAccessEnd = accessEndsAt.getTime() + accessEndOffsetMilliseconds;

  expect(getNextAccessEnd(store)).toBe(localAccessEnd);
  expect(removeEndedAccess(store, localAccessEnd - 1)).toBe(store);

  const storeAfterEnd = removeEndedAccess(store, localAccessEnd);
  expect(viewOf(storeAfterEnd, RECEIVED_AT)).toEqual({
    status: CurrentStateStatus.NotShared,
    state: null,
  });
  expect(getNextAccessEnd(storeAfterEnd)).toBeNull();

  // The answer of a request from before the end does not give back the access
  expect(
    viewOf(
      applyGranted(storeAfterEnd, createPlayerStatus(RECEIVED_AT), {
        ...REQUEST,
        changedKeys: new Set([KEY]),
      }),
      RECEIVED_AT,
    ).status,
  ).toBe(CurrentStateStatus.NotShared);
});
