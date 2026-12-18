import type { WatchCurrentStatesOutput } from "@sam-monorepo/application";
import {
  ACCESS_CHANGED_EVENT_NAME,
  CapabilityId,
  ConnectorId,
  GameLocomotion,
  PLAYER_STATUS_CAPABILITY,
  STATE_DELIVERY_EVENT_NAME,
  StateReadAccess,
  WatchLeaseRenewal,
  type CurrentState,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConsumerProblem } from "./consumerProblem";
import {
  CurrentStateStatus,
  getCurrentStateView,
  type CurrentStateScope,
} from "./currentStates";
import {
  CurrentStatesConsumer,
  type TrpcClient,
  type WatchCurrentStatesProcedure,
} from "./CurrentStatesConsumer";

const OWNER_ID = "owner";

const SCOPE: CurrentStateScope = {
  ownerCitizenIds: [OWNER_ID],
  capabilityIds: [CapabilityId.PlayerStatus],
};

const RENEWAL_INTERVAL_MILLISECONDS = 60_000;

const SHORT_INTERVAL_MILLISECONDS = 5_000;

/** The browser and SAM have different clocks */
const SERVER_CLOCK_OFFSET_MILLISECONDS = -3_000;

const getServerTime = () =>
  new Date(Date.now() + SERVER_CLOCK_OFFSET_MILLISECONDS);

const createPlayerStatus = (): CurrentState => ({
  capability_id: CapabilityId.PlayerStatus,
  capability_version: PLAYER_STATUS_CAPABILITY.version,
  value: {
    vitals: {
      health: { current: 100, maximum: 100 },
      oxygen: { current: 1, maximum: 1 },
      hunger: { current: 100, maximum: 100 },
      thirst: { current: 100, maximum: 100 },
      body_temperature: 36.5,
      heart_rate: 72,
      gravity: 1,
      pressure: 1,
      intoxication_level: 0,
      locomotion: GameLocomotion.Seated,
      crew_role: 1,
      seat_name: "RSI_Apollo_SCItem_SeatDashboard_Pilot",
      outside_temperature: 21,
      has_breathable_air: true,
      ambient_radiation_rate: 0,
      player_name: "TestPilot",
      operator_mode: null,
      crime_stat: 0,
    },
    vehicle: null,
    weapons: null,
    tracked_contract: null,
    last_life_event: null,
  },
  observed_at: getServerTime().toISOString(),
  game_environment: "LIVE",
  game_build: null,
  owner_id: OWNER_ID,
  connector_id: ConnectorId.Grpc,
  received_at: getServerTime().toISOString(),
});

type WatchInput = Parameters<WatchCurrentStatesProcedure>[0];

interface RequestOptions {
  readonly signal?: AbortSignal;
}

const watchCurrentStates =
  vi.fn<
    (
      input: WatchInput,
      options?: RequestOptions,
    ) => Promise<WatchCurrentStatesOutput>
  >();
const endWatchLease = vi.fn<() => Promise<unknown>>();

const client = {
  remoteControlProgram: { endWatchLease: { mutate: endWatchLease } },
} as unknown as TrpcClient;

const createConsumer = () =>
  new CurrentStatesConsumer(client, watchCurrentStates, SCOPE);

/** An answer with the access to the owner until `accessEndsAt` (the clock of SAM) */
const answerWithAccess = (
  input: WatchInput,
  accessEndsAt: Date | null = null,
): WatchCurrentStatesOutput => ({
  renewal: input.renew_lease
    ? {
        status: WatchLeaseRenewal.Renewed,
        lease: {
          consumerId: input.consumer_id,
          capabilityIds: input.capability_ids,
          ownerCitizenIds: input.owner_citizen_ids,
          expiresAt: new Date(Date.now() + 3 * RENEWAL_INTERVAL_MILLISECONDS),
          renewalIntervalMilliseconds: RENEWAL_INTERVAL_MILLISECONDS,
          isContinuous: true,
        },
      }
    : { status: WatchLeaseRenewal.NotRequested },
  serverTime: getServerTime(),
  states: [
    {
      ownerId: OWNER_ID,
      capabilityId: CapabilityId.PlayerStatus,
      access: StateReadAccess.Granted,
      state: createPlayerStatus(),
      accessEndsAt,
    },
  ],
});

const answerWithoutAccess = (): WatchCurrentStatesOutput => ({
  renewal: { status: WatchLeaseRenewal.NotRequested },
  serverTime: getServerTime(),
  states: [
    {
      ownerId: OWNER_ID,
      capabilityId: CapabilityId.PlayerStatus,
      access: StateReadAccess.NotShared,
      state: null,
      accessEndsAt: null,
    },
  ],
});

class FakeDocument extends EventTarget {
  visibilityState: DocumentVisibilityState = "visible";

  setVisibility(visibilityState: DocumentVisibilityState) {
    this.visibilityState = visibilityState;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

let fakeDocument: FakeDocument;

beforeEach(() => {
  vi.useFakeTimers();
  fakeDocument = new FakeDocument();
  vi.stubGlobal("document", fakeDocument);
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), {
      setTimeout: (callback: () => void, milliseconds: number) =>
        setTimeout(callback, milliseconds),
      clearTimeout: (timeout: ReturnType<typeof setTimeout> | undefined) => {
        clearTimeout(timeout);
      },
    }),
  );
  watchCurrentStates.mockImplementation((input) =>
    Promise.resolve(answerWithAccess(input)),
  );
  endWatchLease.mockResolvedValue({ isEnded: true });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Starts a consumer with a subscribed realtime channel, and waits for its first requests */
const startConsumer = async () => {
  const consumer = createConsumer();
  consumer.start();
  consumer.realtimeHandlers.onSubscribed();
  await vi.advanceTimersByTimeAsync(0);
  return consumer;
};

const getStatus = (consumer: CurrentStatesConsumer) =>
  getCurrentStateView(
    consumer.getSnapshot().store,
    OWNER_ID,
    CapabilityId.PlayerStatus,
    { now: new Date(), hasProblem: false },
  ).status;

const getRenewals = () =>
  watchCurrentStates.mock.calls.map(([input]) => input.renew_lease);

const getEndedCapabilityIds = () =>
  endWatchLease.mock.calls.map(
    (call) =>
      (call as unknown as [{ capability_id: StateCapabilityId }])[0]
        .capability_id,
  );

test("sends one request each minute while the realtime delivery works, else every 5 seconds", async () => {
  const consumer = await startConsumer();
  // The first request renews the leases. The subscription reads again, because the events before it are lost.
  expect(getRenewals()).toEqual([true, false]);
  expect(getStatus(consumer)).toBe(CurrentStateStatus.Current);
  expect(consumer.getSnapshot().serverClockOffsetMilliseconds).toBe(
    SERVER_CLOCK_OFFSET_MILLISECONDS,
  );

  await vi.advanceTimersByTimeAsync(RENEWAL_INTERVAL_MILLISECONDS - 1);
  expect(watchCurrentStates).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1);
  expect(getRenewals()).toEqual([true, false, true]);

  consumer.realtimeHandlers.onUnsubscribed();
  await vi.advanceTimersByTimeAsync(SHORT_INTERVAL_MILLISECONDS);
  expect(getRenewals()).toEqual([true, false, true, false]);

  consumer.stop();
  await vi.advanceTimersByTimeAsync(RENEWAL_INTERVAL_MILLISECONDS);
  expect(watchCurrentStates).toHaveBeenCalledTimes(4);
  expect(getEndedCapabilityIds()).toEqual([CapabilityId.PlayerStatus]);
});

test.each([
  {
    status: WatchLeaseRenewal.TooManyLeases,
    problem: ConsumerProblem.TooManyConsumers,
  },
  { status: WatchLeaseRenewal.WithoutRelay, problem: null },
] as const)(
  "sends the request every 5 seconds after the renewal answer $status, and ends no lease",
  async ({ status, problem }) => {
    watchCurrentStates.mockImplementation((input) =>
      Promise.resolve({
        ...answerWithAccess(input),
        renewal: input.renew_lease
          ? { status }
          : { status: WatchLeaseRenewal.NotRequested },
      }),
    );
    const consumer = await startConsumer();
    expect(getRenewals()).toEqual([true, false]);
    expect(consumer.getSnapshot().problem).toBe(problem);

    await vi.advanceTimersByTimeAsync(SHORT_INTERVAL_MILLISECONDS - 1);
    expect(watchCurrentStates).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(getRenewals()).toEqual([true, false, false]);

    // The renewal made no lease
    consumer.stop();
    expect(endWatchLease).not.toHaveBeenCalled();
  },
);

test("sends the request every 5 seconds after a failed request, until a renewal brings back the interval of one minute", async () => {
  const consumer = await startConsumer();
  watchCurrentStates.mockClear();
  watchCurrentStates.mockRejectedValueOnce(new Error("Failed to fetch"));

  // A request without a renewal fails
  consumer.realtimeHandlers.events[ACCESS_CHANGED_EVENT_NAME]({});
  await vi.advanceTimersByTimeAsync(0);
  expect(getRenewals()).toEqual([false]);
  expect(consumer.getSnapshot().problem).toBe(ConsumerProblem.RequestFailed);

  await vi.advanceTimersByTimeAsync(SHORT_INTERVAL_MILLISECONDS);
  expect(getRenewals()).toEqual([false, true]);
  expect(consumer.getSnapshot().problem).toBeNull();

  await vi.advanceTimersByTimeAsync(RENEWAL_INTERVAL_MILLISECONDS - 1);
  expect(watchCurrentStates).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1);
  expect(getRenewals()).toEqual([false, true, true]);

  consumer.stop();
});

test("ends only the leases of a renewal that made them", async () => {
  // The first renewal fails, thus no lease of the session exists for sure
  watchCurrentStates.mockRejectedValueOnce(new Error("Failed to fetch"));
  const consumer = createConsumer();
  consumer.start();
  await vi.advanceTimersByTimeAsync(0);
  consumer.stop();
  expect(endWatchLease).not.toHaveBeenCalled();

  // A renewal of a capability that leaves the scope ends its lease
  consumer.start();
  consumer.realtimeHandlers.onSubscribed();
  await vi.advanceTimersByTimeAsync(0);
  consumer.setScope({
    ownerCitizenIds: [OWNER_ID],
    capabilityIds: [CapabilityId.WalletBalance],
  });
  await vi.advanceTimersByTimeAsync(0);
  expect(getEndedCapabilityIds()).toEqual([CapabilityId.PlayerStatus]);

  consumer.stop();
  expect(getEndedCapabilityIds()).toEqual([
    CapabilityId.PlayerStatus,
    CapabilityId.WalletBalance,
  ]);
});

test("aborts the running request on a change of the scope, and renews the leases for the new scope", async () => {
  const consumer = await startConsumer();
  watchCurrentStates.mockClear();
  // Like the client of tRPC, the request fails when its signal aborts
  watchCurrentStates.mockImplementationOnce(
    (_input, options) =>
      new Promise((_resolve, reject) => {
        options?.signal?.addEventListener("abort", () => {
          reject(new Error("The request was aborted"));
        });
      }),
  );

  consumer.realtimeHandlers.events[ACCESS_CHANGED_EVENT_NAME]({});
  await vi.advanceTimersByTimeAsync(0);
  consumer.setScope({
    ownerCitizenIds: [OWNER_ID, "other owner"],
    capabilityIds: [CapabilityId.PlayerStatus],
  });
  await vi.advanceTimersByTimeAsync(0);

  expect(
    watchCurrentStates.mock.calls.map(([input, options]) => ({
      ownerCitizenIds: input.owner_citizen_ids,
      isRenewal: input.renew_lease,
      isAborted: options?.signal?.aborted,
    })),
  ).toEqual([
    { ownerCitizenIds: [OWNER_ID], isRenewal: false, isAborted: true },
    {
      ownerCitizenIds: [OWNER_ID, "other owner"],
      isRenewal: true,
      isAborted: false,
    },
  ]);
  // The abort is no problem
  expect(consumer.getSnapshot().problem).toBeNull();
  expect(getStatus(consumer)).toBe(CurrentStateStatus.Current);

  consumer.stop();
});

test("removes the value at the end of the access, and reads again", async () => {
  const accessMilliseconds = 10_000;
  watchCurrentStates.mockImplementation((input) =>
    Promise.resolve(
      answerWithAccess(
        input,
        new Date(getServerTime().getTime() + accessMilliseconds),
      ),
    ),
  );
  const consumer = await startConsumer();
  watchCurrentStates.mockClear();

  await vi.advanceTimersByTimeAsync(accessMilliseconds - 1);
  expect(getStatus(consumer)).toBe(CurrentStateStatus.Current);
  expect(watchCurrentStates).not.toHaveBeenCalled();

  // The end removes the value before the answer of the request
  watchCurrentStates.mockImplementation(() => new Promise(() => undefined));
  await vi.advanceTimersByTimeAsync(1);
  expect(getStatus(consumer)).toBe(CurrentStateStatus.NotShared);
  expect(watchCurrentStates).toHaveBeenCalledTimes(1);

  consumer.stop();
});

test("keeps the value out after the end of the access, also when a request from before the end answers later", async () => {
  const accessEndsAt = new Date(getServerTime().getTime() + 10_000);
  watchCurrentStates.mockImplementation((input) =>
    Promise.resolve(answerWithAccess(input, accessEndsAt)),
  );
  const consumer = await startConsumer();
  await vi.advanceTimersByTimeAsync(9_000);

  // SAM reads before the end, and the answer arrives after the end
  let answerRequest = () => undefined;
  watchCurrentStates.mockImplementationOnce(
    (input) =>
      new Promise((resolve) => {
        const answer = answerWithAccess(input, accessEndsAt);
        answerRequest = () => {
          resolve(answer);
        };
      }),
  );
  consumer.realtimeHandlers.events[ACCESS_CHANGED_EVENT_NAME]({});
  await vi.advanceTimersByTimeAsync(0);
  watchCurrentStates.mockImplementation(() => new Promise(() => undefined));
  await vi.advanceTimersByTimeAsync(2_000);
  expect(getStatus(consumer)).toBe(CurrentStateStatus.NotShared);

  answerRequest();
  await vi.advanceTimersByTimeAsync(0);
  expect(getStatus(consumer)).toBe(CurrentStateStatus.NotShared);
  // The end requested a new snapshot
  expect(watchCurrentStates).toHaveBeenCalledTimes(4);

  consumer.stop();
});

test("reads at once after the event of a changed access, and keeps a late delivery out", async () => {
  const consumer = await startConsumer();
  watchCurrentStates.mockClear();
  watchCurrentStates.mockImplementation(() =>
    Promise.resolve(answerWithoutAccess()),
  );

  consumer.realtimeHandlers.events[ACCESS_CHANGED_EVENT_NAME]({});
  await vi.advanceTimersByTimeAsync(0);
  expect(watchCurrentStates).toHaveBeenCalledTimes(1);
  expect(getStatus(consumer)).toBe(CurrentStateStatus.NotShared);

  // The relay checked this value before the revocation. A new snapshot tells, not at once.
  consumer.realtimeHandlers.events[STATE_DELIVERY_EVENT_NAME]({
    states: [createPlayerStatus()],
  });
  await vi.advanceTimersByTimeAsync(0);
  expect(getStatus(consumer)).toBe(CurrentStateStatus.NotShared);
  expect(watchCurrentStates).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(SHORT_INTERVAL_MILLISECONDS);
  expect(watchCurrentStates).toHaveBeenCalledTimes(2);
  expect(getStatus(consumer)).toBe(CurrentStateStatus.NotShared);

  consumer.stop();
});

test("sends no request while the tab is hidden, and reads at once when it is visible", async () => {
  const consumer = await startConsumer();
  watchCurrentStates.mockClear();

  fakeDocument.setVisibility("hidden");
  consumer.realtimeHandlers.events[ACCESS_CHANGED_EVENT_NAME]({});
  consumer.realtimeHandlers.onUnsubscribed();
  consumer.realtimeHandlers.onSubscribed();
  await vi.advanceTimersByTimeAsync(5 * RENEWAL_INTERVAL_MILLISECONDS);
  expect(watchCurrentStates).not.toHaveBeenCalled();

  fakeDocument.setVisibility("visible");
  await vi.advanceTimersByTimeAsync(0);
  // The lease expired in the meantime
  expect(getRenewals()).toEqual([true]);

  consumer.stop();
});

test("a snapshot keeps only a value that the relay delivered during its request", async () => {
  const consumer = await startConsumer();
  // The access stays, but the snapshot has no value, for example after the revocation of a live grant next to a history grant
  let answerRequest = () => undefined;
  watchCurrentStates.mockImplementation(
    (input) =>
      new Promise((resolve) => {
        const answer = answerWithAccess(input);
        answerRequest = () => {
          resolve({
            ...answer,
            states: answer.states.map((state) => ({ ...state, state: null })),
          });
        };
      }),
  );

  consumer.realtimeHandlers.events[ACCESS_CHANGED_EVENT_NAME]({});
  await vi.advanceTimersByTimeAsync(1_000);
  consumer.realtimeHandlers.events[STATE_DELIVERY_EVENT_NAME]({
    states: [createPlayerStatus()],
  });
  answerRequest();
  await vi.advanceTimersByTimeAsync(0);
  expect(getStatus(consumer)).toBe(CurrentStateStatus.Current);

  consumer.realtimeHandlers.events[ACCESS_CHANGED_EVENT_NAME]({});
  answerRequest();
  await vi.advanceTimersByTimeAsync(0);
  expect(getStatus(consumer)).toBe(CurrentStateStatus.NoValue);

  consumer.stop();
});
