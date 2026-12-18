import {
  CapabilityId,
  ConnectorId,
  PLAYER_STATUS_CAPABILITY,
  StateReadAccess,
  type CurrentState,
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

const millisecondsAfter = (date: Date, milliseconds: number) =>
  new Date(date.getTime() + milliseconds);

/** The store after a delivery */
const deliver = (
  store: CurrentStateStore,
  states: CurrentState[],
  scope = SCOPE,
) => applyDeliveredCurrentStates(store, states, scope).store;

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

/** The store after a snapshot with access to the ship status of the owner */
const applyGranted = (
  store: CurrentStateStore,
  state: CurrentState | null,
  request: SnapshotRequest,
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
    const store = applyGranted(EMPTY_CURRENT_STATE_STORE, null, REQUEST);

    expect(viewOf(store, RECEIVED_AT).status).toBe(CurrentStateStatus.NoValue);
  });
});

describe("the merge of the snapshots and the deliveries", () => {
  const olderState = createPlayerStatus(RECEIVED_AT);
  const newerState = createPlayerStatus(millisecondsAfter(RECEIVED_AT, 2_000));

  test("a snapshot with access and without a value removes the old value", () => {
    // For example a revoked live grant next to a history grant, or a value outside of the live window
    const delivered = deliver(EMPTY_CURRENT_STATE_STORE, [newerState]);
    const store = applyGranted(delivered, null, REQUEST);

    expect(viewOf(store, RECEIVED_AT).status).toBe(CurrentStateStatus.NoValue);
  });

  test("a value delivered during the request stays when it is newer", () => {
    const delivered = deliver(EMPTY_CURRENT_STATE_STORE, [newerState]);
    const request = { ...REQUEST, changedKeys: new Set([KEY]) };

    expect(
      viewOf(applyGranted(delivered, null, request), RECEIVED_AT).state,
    ).toBe(newerState);
    expect(
      viewOf(applyGranted(delivered, olderState, request), RECEIVED_AT).state,
    ).toBe(newerState);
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
    );

    expect(viewOf(store, RECEIVED_AT)).toEqual({
      status: CurrentStateStatus.NotShared,
      state: null,
    });

    // A late delivery stays out until a snapshot gives the access again
    expect(applyDeliveredCurrentStates(store, [newerState], SCOPE)).toEqual({
      store,
      isSnapshotNecessary: true,
    });
  });

  test("an older delivery changes nothing", () => {
    const store = deliver(EMPTY_CURRENT_STATE_STORE, [newerState]);

    expect(deliver(store, [olderState])).toBe(store);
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
  );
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
