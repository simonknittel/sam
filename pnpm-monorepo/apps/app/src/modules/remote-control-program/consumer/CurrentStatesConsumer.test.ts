import type { WatchCurrentStatesOutput } from "@sam-monorepo/application";
import {
  ACCESS_CHANGED_EVENT_NAME,
  CapabilityId,
  ConnectorId,
  createCurrentStateChange,
  GameLocomotion,
  GRPC_CONNECTOR,
  LiveUpdateInterval,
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
} from "./CurrentStatesConsumer";
import type { RealtimeChannelHandlers } from "./realtimeChannel";

const OWNER_ID = "owner";

const SCOPE: CurrentStateScope = {
  ownerCitizenIds: [OWNER_ID],
  capabilityIds: [CapabilityId.PlayerStatus],
};

const RENEWAL_INTERVAL_MILLISECONDS = 60_000;

const SHORT_INTERVAL_MILLISECONDS = 5_000;

/** A hidden tab pauses the consumer after this time */
const PAUSE_DELAY_MILLISECONDS = 5_000;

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

type WatchInput = Parameters<
  TrpcClient["remoteControlProgram"]["watchCurrentStates"]["mutate"]
>[0];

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
const endWatchLease =
  vi.fn<
    (input: {
      consumer_id: string;
      capability_ids: StateCapabilityId[];
    }) => Promise<unknown>
  >();

const client = {
  remoteControlProgram: {
    endWatchLease: { mutate: endWatchLease },
    watchCurrentStates: { mutate: watchCurrentStates },
  },
} as unknown as TrpcClient;

const createConsumer = () =>
  new CurrentStatesConsumer(client, SCOPE, LiveUpdateInterval.Slow);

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

/** The channel of the viewer in the realtime service */
class FakeChannel {
  #handlers: RealtimeChannelHandlers | null = null;

  readonly subscribe = (handlers: RealtimeChannelHandlers) => {
    this.#handlers = handlers;
    return () => {
      this.#handlers = null;
      handlers.onUnsubscribed();
    };
  };

  get isWatched() {
    return this.#handlers !== null;
  }

  /** The realtime service accepted the subscription */
  succeed() {
    this.#handlers?.onSubscribed();
  }

  loseConnection() {
    this.#handlers?.onUnsubscribed();
  }

  send(eventName: string, data: unknown) {
    this.#handlers?.events[eventName]?.(data);
  }
}

let channel: FakeChannel;

beforeEach(() => {
  channel = new FakeChannel();
});

/** Starts a consumer, and waits for its requests before and after the subscription of the channel */
const startConsumer = async () => {
  const consumer = createConsumer();
  consumer.connectChannel(channel.subscribe);
  consumer.start();
  channel.succeed();
  await vi.advanceTimersByTimeAsync(0);
  return consumer;
};

const getView = (consumer: CurrentStatesConsumer) =>
  getCurrentStateView(
    consumer.getSnapshot().store,
    OWNER_ID,
    CapabilityId.PlayerStatus,
    { now: new Date(), hasProblem: false },
  );

const getStatus = (consumer: CurrentStatesConsumer) => getView(consumer).status;

const getRenewals = () =>
  watchCurrentStates.mock.calls.map(([input]) => input.renew_lease);

/** The ids of the leases of each request that renewed them */
const getRenewalConsumerIds = () =>
  watchCurrentStates.mock.calls.flatMap(([input]) =>
    input.renew_lease ? [input.consumer_id] : [],
  );

const getEndedLeases = () => endWatchLease.mock.calls.map(([input]) => input);

const getEndedCapabilityIds = () =>
  getEndedLeases().flatMap((lease) => lease.capability_ids);

test("sends one request each minute while the realtime delivery works, else every 5 seconds", async () => {
  const consumer = await startConsumer();
  // The relay sends the full states at once after a new lease, thus the leases start with the subscription
  expect(getRenewals()).toEqual([false, true]);
  expect(getStatus(consumer)).toBe(CurrentStateStatus.Current);
  expect(consumer.getSnapshot().serverClockOffsetMilliseconds).toBe(
    SERVER_CLOCK_OFFSET_MILLISECONDS,
  );

  await vi.advanceTimersByTimeAsync(RENEWAL_INTERVAL_MILLISECONDS - 1);
  expect(watchCurrentStates).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1);
  expect(getRenewals()).toEqual([false, true, true]);

  channel.loseConnection();
  await vi.advanceTimersByTimeAsync(SHORT_INTERVAL_MILLISECONDS);
  expect(getRenewals()).toEqual([false, true, true, false]);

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
    expect(getRenewals()).toEqual([false, true]);
    expect(consumer.getSnapshot().problem).toBe(problem);

    await vi.advanceTimersByTimeAsync(SHORT_INTERVAL_MILLISECONDS - 1);
    expect(watchCurrentStates).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(getRenewals()).toEqual([false, true, false]);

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
  channel.send(ACCESS_CHANGED_EVENT_NAME, {});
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
  // The renewals fail, thus no lease of the session exists for sure
  watchCurrentStates
    .mockRejectedValueOnce(new Error("Failed to fetch"))
    .mockRejectedValueOnce(new Error("Failed to fetch"));
  const consumer = await startConsumer();
  expect(getRenewals()).toEqual([false, true]);
  consumer.stop();
  expect(endWatchLease).not.toHaveBeenCalled();

  // A renewal of a capability that leaves the scope ends its lease
  consumer.start();
  channel.succeed();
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

  channel.send(ACCESS_CHANGED_EVENT_NAME, {});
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
  channel.send(ACCESS_CHANGED_EVENT_NAME, {});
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

  channel.send(ACCESS_CHANGED_EVENT_NAME, {});
  await vi.advanceTimersByTimeAsync(0);
  expect(watchCurrentStates).toHaveBeenCalledTimes(1);
  expect(getStatus(consumer)).toBe(CurrentStateStatus.NotShared);

  // The relay checked this value before the revocation. A new snapshot tells, not at once.
  channel.send(STATE_DELIVERY_EVENT_NAME, {
    states: [createPlayerStatus()],
    changes: [],
  });
  await vi.advanceTimersByTimeAsync(0);
  expect(getStatus(consumer)).toBe(CurrentStateStatus.NotShared);
  expect(watchCurrentStates).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(SHORT_INTERVAL_MILLISECONDS);
  expect(watchCurrentStates).toHaveBeenCalledTimes(2);
  expect(getStatus(consumer)).toBe(CurrentStateStatus.NotShared);

  consumer.stop();
});

test("a new access starts new leases at once, thus the relay sends the full states", async () => {
  watchCurrentStates.mockImplementation((input) =>
    Promise.resolve({
      ...answerWithAccess(input),
      states: answerWithoutAccess().states,
    }),
  );
  const consumer = await startConsumer();
  const [oldId] = getRenewalConsumerIds();

  watchCurrentStates.mockImplementation((input) =>
    Promise.resolve(answerWithAccess(input)),
  );
  channel.send(ACCESS_CHANGED_EVENT_NAME, {});
  await vi.advanceTimersByTimeAsync(0);
  const [, newId, ...otherIds] = getRenewalConsumerIds();
  expect(newId).not.toBe(oldId);
  expect(otherIds).toEqual([]);
  expect(getEndedLeases()).toEqual([
    { consumer_id: oldId, capability_ids: [CapabilityId.PlayerStatus] },
  ]);

  consumer.stop();
});

test("a new subscription of the channel starts new leases with a new id, and ends the old ones", async () => {
  const consumer = await startConsumer();
  const [oldId] = getRenewalConsumerIds();
  channel.loseConnection();
  await vi.advanceTimersByTimeAsync(SHORT_INTERVAL_MILLISECONDS);

  channel.succeed();
  await vi.advanceTimersByTimeAsync(0);
  const [, newId, ...otherIds] = getRenewalConsumerIds();
  expect(newId).not.toBe(oldId);
  expect(otherIds).toEqual([]);
  expect(getEndedLeases()).toEqual([
    { consumer_id: oldId, capability_ids: [CapabilityId.PlayerStatus] },
  ]);

  consumer.stop();
  expect(getEndedLeases().at(-1)?.consumer_id).toBe(newId);
});

test("a short look at a different tab changes nothing", async () => {
  const consumer = await startConsumer();
  watchCurrentStates.mockClear();

  fakeDocument.setVisibility("hidden");
  await vi.advanceTimersByTimeAsync(PAUSE_DELAY_MILLISECONDS - 1);
  fakeDocument.setVisibility("visible");
  await vi.advanceTimersByTimeAsync(PAUSE_DELAY_MILLISECONDS);

  expect(channel.isWatched).toBe(true);
  expect(watchCurrentStates).not.toHaveBeenCalled();
  expect(endWatchLease).not.toHaveBeenCalled();

  consumer.stop();
});

test("a hidden tab ends its leases and leaves the channel, and keeps the last values until it reads again", async () => {
  const consumer = await startConsumer();
  const [oldId] = getRenewalConsumerIds();
  watchCurrentStates.mockClear();

  fakeDocument.setVisibility("hidden");
  await vi.advanceTimersByTimeAsync(PAUSE_DELAY_MILLISECONDS);
  expect(channel.isWatched).toBe(false);
  expect(getEndedLeases()).toEqual([
    { consumer_id: oldId, capability_ids: [CapabilityId.PlayerStatus] },
  ]);
  await vi.advanceTimersByTimeAsync(5 * RENEWAL_INTERVAL_MILLISECONDS);
  expect(watchCurrentStates).not.toHaveBeenCalled();

  // Without an answer, the last value shows
  watchCurrentStates.mockImplementationOnce(() => new Promise(() => undefined));
  fakeDocument.setVisibility("visible");
  expect(channel.isWatched).toBe(true);
  expect(watchCurrentStates).toHaveBeenCalledTimes(1);
  expect(getStatus(consumer)).toBe(CurrentStateStatus.Stale);

  consumer.stop();
});

test("the end of the pause makes new leases with the new subscription", async () => {
  const consumer = await startConsumer();
  const [oldId] = getRenewalConsumerIds();

  fakeDocument.setVisibility("hidden");
  await vi.advanceTimersByTimeAsync(PAUSE_DELAY_MILLISECONDS);
  watchCurrentStates.mockClear();
  fakeDocument.setVisibility("visible");
  channel.succeed();
  await vi.advanceTimersByTimeAsync(0);

  expect(getRenewals()).toEqual([false, true]);
  expect(getRenewalConsumerIds()).not.toContain(oldId);

  consumer.stop();
});

test("removes a value whose access ended while the tab was hidden, before the answer of the request", async () => {
  watchCurrentStates.mockImplementation((input) =>
    Promise.resolve(
      answerWithAccess(input, new Date(getServerTime().getTime() + 20_000)),
    ),
  );
  const consumer = await startConsumer();

  fakeDocument.setVisibility("hidden");
  await vi.advanceTimersByTimeAsync(RENEWAL_INTERVAL_MILLISECONDS);
  watchCurrentStates.mockImplementation(() => new Promise(() => undefined));
  fakeDocument.setVisibility("visible");
  expect(getStatus(consumer)).toBe(CurrentStateStatus.NotShared);

  consumer.stop();
});

test("ends a lease whose renewal answers after the tab was hidden", async () => {
  let answerRenewal = () => undefined;
  watchCurrentStates.mockImplementation(
    (input) =>
      new Promise((resolve) => {
        const answer = () => {
          resolve(answerWithAccess(input));
        };
        if (input.renew_lease)
          answerRenewal = () => {
            answer();
          };
        else answer();
      }),
  );
  const consumer = await startConsumer();
  fakeDocument.setVisibility("hidden");
  await vi.advanceTimersByTimeAsync(PAUSE_DELAY_MILLISECONDS);
  expect(endWatchLease).not.toHaveBeenCalled();

  answerRenewal();
  await vi.advanceTimersByTimeAsync(0);
  expect(getEndedLeases().map((lease) => lease.consumer_id)).toEqual(
    getRenewalConsumerIds(),
  );

  consumer.stop();
});

test("a page that closes during a renewal ends its leases", async () => {
  watchCurrentStates.mockImplementation((input) =>
    input.renew_lease
      ? new Promise(() => undefined)
      : Promise.resolve(answerWithAccess(input)),
  );
  const consumer = await startConsumer();
  expect(getRenewals()).toEqual([false, true]);

  window.dispatchEvent(new Event("pagehide"));
  expect(getEndedLeases()).toEqual([
    {
      consumer_id: getRenewalConsumerIds()[0],
      capability_ids: [CapabilityId.PlayerStatus],
    },
  ]);

  consumer.stop();
});

test("a page that opens in a hidden tab sends its first request when it is visible", async () => {
  fakeDocument.visibilityState = "hidden";
  const consumer = await startConsumer();
  expect(watchCurrentStates).not.toHaveBeenCalled();
  expect(channel.isWatched).toBe(false);

  fakeDocument.setVisibility("visible");
  expect(watchCurrentStates).toHaveBeenCalledTimes(1);

  consumer.stop();
});

test("applies the changes of the relay, and waits for the next full state after a lost event", async () => {
  const consumer = await startConsumer();
  watchCurrentStates.mockClear();
  const first = createPlayerStatus();
  const [second, third] = [250, 500].map((milliseconds) => ({
    ...first,
    observed_at: new Date(
      Date.parse(first.observed_at) + milliseconds,
    ).toISOString(),
  })) as [CurrentState, CurrentState];
  const getObservedAt = () =>
    getView(consumer).state?.observed_at ?? "no value";

  channel.send(STATE_DELIVERY_EVENT_NAME, { states: [first], changes: [] });
  channel.send(STATE_DELIVERY_EVENT_NAME, {
    states: [],
    changes: [createCurrentStateChange(first, second)],
  });
  expect(getObservedAt()).toBe(second.observed_at);

  // The event with the change from `second` to this state did not arrive
  const last = {
    ...third,
    observed_at: new Date(Date.parse(third.observed_at) + 250).toISOString(),
  };
  channel.send(STATE_DELIVERY_EVENT_NAME, {
    states: [],
    changes: [createCurrentStateChange(third, last)],
  });
  expect(getObservedAt()).toBe(second.observed_at);
  await vi.advanceTimersByTimeAsync(SHORT_INTERVAL_MILLISECONDS);
  expect(watchCurrentStates).not.toHaveBeenCalled();

  channel.send(STATE_DELIVERY_EVENT_NAME, { states: [last], changes: [] });
  expect(getObservedAt()).toBe(last.observed_at);

  consumer.stop();
});

test("a snapshot without a value keeps only a value that the relay delivered during its request, and the consumer reads again soon", async () => {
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

  channel.send(ACCESS_CHANGED_EVENT_NAME, {});
  await vi.advanceTimersByTimeAsync(1_000);
  channel.send(STATE_DELIVERY_EVENT_NAME, {
    states: [createPlayerStatus()],
    changes: [],
  });
  answerRequest();
  await vi.advanceTimersByTimeAsync(0);
  expect(getStatus(consumer)).toBe(CurrentStateStatus.Current);

  // After one block of the history lane and its upload
  watchCurrentStates.mockClear();
  await vi.advanceTimersByTimeAsync(GRPC_CONNECTOR.historyBlockMilliseconds);
  expect(watchCurrentStates).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(2_000);
  expect(watchCurrentStates).toHaveBeenCalledTimes(1);
  answerRequest();
  await vi.advanceTimersByTimeAsync(0);
  expect(getStatus(consumer)).toBe(CurrentStateStatus.NoValue);

  consumer.stop();
});
