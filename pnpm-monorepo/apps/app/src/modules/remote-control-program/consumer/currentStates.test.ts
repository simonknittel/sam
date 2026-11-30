import {
  CapabilityId,
  ConnectorId,
  SHIP_STATUS_CAPABILITY,
  StateReadAccess,
  type CurrentState,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import {
  applyCurrentStateSnapshot,
  applyDeliveredCurrentStates,
  CurrentStateStatus,
  EMPTY_CURRENT_STATE_STORE,
  getCurrentStateView,
  getServerClockOffsetMilliseconds,
  type CurrentStateScope,
} from "./currentStates";

const OWNER_ID = "owner";
const OTHER_OWNER_ID = "other-owner";

const RECEIVED_AT = new Date("2026-11-29T18:00:00.000Z");

const SCOPE: CurrentStateScope = {
  ownerCitizenIds: [OWNER_ID, OTHER_OWNER_ID],
  capabilityIds: [CapabilityId.PlayerVitals, CapabilityId.ShipStatus],
};

const createShipStatus = (
  receivedAt: Date,
  ownerId = OWNER_ID,
): CurrentState => ({
  capability_id: CapabilityId.ShipStatus,
  capability_version: SHIP_STATUS_CAPABILITY.version,
  value: { vehicle: null },
  observed_at: receivedAt.toISOString(),
  game_environment: "LIVE",
  game_build: null,
  owner_id: ownerId,
  connector_id: ConnectorId.Grpc,
  received_at: receivedAt.toISOString(),
});

const millisecondsAfter = (date: Date, milliseconds: number) =>
  new Date(date.getTime() + milliseconds);

const viewOf = (
  store: Parameters<typeof getCurrentStateView>[0],
  now: Date,
  hasProblem = false,
) =>
  getCurrentStateView(store, OWNER_ID, CapabilityId.ShipStatus, {
    now,
    hasProblem,
  });

describe("the stale state", () => {
  const store = applyDeliveredCurrentStates(
    EMPTY_CURRENT_STATE_STORE,
    [createShipStatus(RECEIVED_AT)],
    SCOPE,
  );

  test.each([
    { age: 0, expected: CurrentStateStatus.Current },
    {
      age: SHIP_STATUS_CAPABILITY.staleAfterMilliseconds,
      expected: CurrentStateStatus.Current,
    },
    {
      age: SHIP_STATUS_CAPABILITY.staleAfterMilliseconds + 1,
      expected: CurrentStateStatus.Stale,
    },
    // An offset of the clock that is not exact
    { age: -5_000, expected: CurrentStateStatus.Current },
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

  test.each([
    {
      access: StateReadAccess.NotShared,
      expected: CurrentStateStatus.NotShared,
    },
    { access: StateReadAccess.Granted, expected: CurrentStateStatus.NoValue },
  ])("the snapshot gives $access", ({ access, expected }) => {
    const store = applyCurrentStateSnapshot(
      EMPTY_CURRENT_STATE_STORE,
      [
        {
          ownerId: OWNER_ID,
          capabilityId: CapabilityId.ShipStatus,
          access,
          state: null,
        },
      ],
      SCOPE,
    );

    expect(viewOf(store, RECEIVED_AT).status).toBe(expected);
  });
});

describe("the merge of the snapshots and the deliveries", () => {
  const olderState = createShipStatus(RECEIVED_AT);
  const newerState = createShipStatus(millisecondsAfter(RECEIVED_AT, 2_000));

  test("a delivery during the snapshot stays when it is newer", () => {
    const delivered = applyDeliveredCurrentStates(
      EMPTY_CURRENT_STATE_STORE,
      [newerState],
      SCOPE,
    );
    const store = applyCurrentStateSnapshot(
      delivered,
      [
        {
          ownerId: OWNER_ID,
          capabilityId: CapabilityId.ShipStatus,
          access: StateReadAccess.Granted,
          state: olderState,
        },
      ],
      SCOPE,
    );

    expect(viewOf(store, RECEIVED_AT).state).toBe(newerState);
  });

  test("a snapshot without access removes the value", () => {
    const delivered = applyDeliveredCurrentStates(
      EMPTY_CURRENT_STATE_STORE,
      [newerState],
      SCOPE,
    );
    const store = applyCurrentStateSnapshot(
      delivered,
      [
        {
          ownerId: OWNER_ID,
          capabilityId: CapabilityId.ShipStatus,
          access: StateReadAccess.NotShared,
          state: null,
        },
      ],
      SCOPE,
    );

    expect(viewOf(store, RECEIVED_AT)).toEqual({
      status: CurrentStateStatus.NotShared,
      state: null,
    });
  });

  test("an older delivery changes nothing", () => {
    const store = applyDeliveredCurrentStates(
      EMPTY_CURRENT_STATE_STORE,
      [newerState],
      SCOPE,
    );

    expect(applyDeliveredCurrentStates(store, [olderState], SCOPE)).toBe(store);
  });

  test("a delivery outside of the scope changes nothing", () => {
    const store = applyDeliveredCurrentStates(
      EMPTY_CURRENT_STATE_STORE,
      [
        createShipStatus(RECEIVED_AT, "unknown-owner"),
        createShipStatus(RECEIVED_AT),
      ],
      { ...SCOPE, capabilityIds: [CapabilityId.PlayerVitals] },
    );

    expect(store).toBe(EMPTY_CURRENT_STATE_STORE);
  });
});
