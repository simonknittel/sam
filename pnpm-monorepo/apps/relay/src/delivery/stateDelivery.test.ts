import { trace } from "@opentelemetry/api";
import type {
  ApplicationContext,
  CitizenRealtimeEvent,
  FindWatchingViewersInput,
  WatchingViewer,
} from "@sam-monorepo/application";
import {
  CapabilityId,
  CitizenRealtimeChannel,
  ConnectorId,
  GameLocomotion,
  MAXIMUM_STATE_DELIVERY_EVENT_STATES,
  PLAYER_STATUS_CAPABILITY,
  STATE_CAPABILITY_IDS,
  STATE_DELIVERY_EVENT_NAME,
  stateDeliveryEventPayloadSchema,
  WALLET_BALANCE_CAPABILITY,
  type CurrentState,
  type PlayerVitals,
} from "@sam-monorepo/domain";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  createStateDelivery,
  VIEWER_REUSE_MILLISECONDS,
} from "./stateDelivery.js";
import { MAXIMUM_WAITING_MILLISECONDS } from "./viewerPublications.js";

const VIEWER_ID = "viewer";
const START = new Date("2026-11-29T18:00:00.000Z");
const UNLIMITED = { start: null, end: null };
const MAXIMUM_EVENT_PAYLOAD_BYTES = 100 * 1_024;

const PLAYER_VITALS: PlayerVitals = {
  health: { current: 100, maximum: 100 },
  oxygen: { current: 1, maximum: 1 },
  hunger: { current: 100, maximum: 100 },
  thirst: { current: 100, maximum: 100 },
  body_temperature: 36.5,
  heart_rate: 70,
  gravity: 1,
  pressure: 1,
  intoxication_level: 0,
  locomotion: GameLocomotion.OnFoot,
  crew_role: 0,
  seat_name: null,
  outside_temperature: 21,
  has_breathable_air: true,
  ambient_radiation_rate: 0,
  player_name: "TestPilot",
  operator_mode: null,
  crime_stat: 0,
};

const createPlayerStatus = (
  ownerId: string,
  heartRate: number,
  observedAt = START,
): CurrentState => ({
  capability_id: CapabilityId.PlayerStatus,
  capability_version: PLAYER_STATUS_CAPABILITY.version,
  value: {
    vitals: { ...PLAYER_VITALS, heart_rate: heartRate },
    vehicle: null,
    weapons: null,
    tracked_contract: null,
    last_life_event: null,
  },
  owner_id: ownerId,
  connector_id: ConnectorId.Grpc,
  observed_at: observedAt.toISOString(),
  received_at: observedAt.toISOString(),
  game_environment: "LIVE",
  game_build: null,
});

const createWalletBalance = (ownerId: string): CurrentState => ({
  capability_id: CapabilityId.WalletBalance,
  capability_version: WALLET_BALANCE_CAPABILITY.version,
  value: { balance: 4_970_074 },
  owner_id: ownerId,
  connector_id: ConnectorId.Grpc,
  observed_at: START.toISOString(),
  received_at: START.toISOString(),
  game_environment: "LIVE",
  game_build: null,
});

const setUp = ({
  maximumEventPayloadBytes = MAXIMUM_EVENT_PAYLOAD_BYTES,
}: { readonly maximumEventPayloadBytes?: number } = {}) => {
  const publications: CitizenRealtimeEvent[][] = [];
  let failingPublications = 0;
  let viewersByCapability: Partial<Record<CapabilityId, WatchingViewer[]>> = {
    [CapabilityId.PlayerStatus]: [
      { viewerCitizenId: VIEWER_ID, visibleTimeRanges: [UNLIMITED] },
    ],
    [CapabilityId.WalletBalance]: [
      { viewerCitizenId: VIEWER_ID, visibleTimeRanges: [UNLIMITED] },
    ],
  };

  const findWatchingViewers = vi.fn(
    async (_context: ApplicationContext, input: FindWatchingViewersInput) =>
      new Map(
        input.capabilityIds.map((capabilityId) => [
          capabilityId,
          viewersByCapability[capabilityId] ?? [],
        ]),
      ),
  );
  const context = {
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    tracer: trace.getTracer("test"),
    realtime: {
      terminateUserConnections: async () => undefined,
      publishToCitizens: async (events: readonly CitizenRealtimeEvent[]) => {
        if (failingPublications > 0) {
          failingPublications -= 1;
          throw new Error("The realtime server cannot be reached");
        }
        publications.push([...events]);
      },
    },
  } as Partial<ApplicationContext> as ApplicationContext;

  const delivery = createStateDelivery({
    context,
    maximumEventPayloadBytes,
    findWatchingViewers,
  });

  return {
    publications,
    findWatchingViewers,
    setViewers: (
      nextViewers: Partial<Record<CapabilityId, WatchingViewer[]>>,
    ) => {
      viewersByCapability = nextViewers;
    },
    failNextPublications: (count: number) => {
      failingPublications = count;
    },
    deliver: (states: readonly CurrentState[]) => {
      for (const ownerId of new Set(states.map((state) => state.owner_id)))
        delivery.deliver({
          ownerCitizenId: ownerId,
          states: states.filter((state) => state.owner_id === ownerId),
        });
    },
  };
};

/** The states of each event of one publication, as the consumer client reads them */
const parsePublication = (events: readonly CitizenRealtimeEvent[]) =>
  events.map((event) => {
    expect(event.channel).toBe(CitizenRealtimeChannel.RemoteControlProgram);
    expect(event.name).toBe(STATE_DELIVERY_EVENT_NAME);
    expect(event.citizenId).toBe(VIEWER_ID);
    return stateDeliveryEventPayloadSchema.parse(event.data).states;
  });

const summarize = (states: readonly CurrentState[]) =>
  states.map((state) => ({
    ownerId: state.owner_id,
    capabilityId: state.capability_id,
    heartRate:
      state.capability_id === CapabilityId.PlayerStatus
        ? (state.value.vitals?.heart_rate ?? null)
        : null,
  }));

const advance = (milliseconds: number) =>
  vi.advanceTimersByTimeAsync(milliseconds);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});

afterEach(() => {
  vi.useRealTimers();
});

test("sends a maximum of one publication in 2 seconds with the newest state of each owner and capability", async () => {
  const { deliver, publications } = setUp();

  deliver([createPlayerStatus("owner", 70), createWalletBalance("owner")]);
  await advance(0);
  expect(
    publications.map(parsePublication).map((events) => events.map(summarize)),
  ).toEqual([
    [
      [
        {
          ownerId: "owner",
          capabilityId: CapabilityId.PlayerStatus,
          heartRate: 70,
        },
        {
          ownerId: "owner",
          capabilityId: CapabilityId.WalletBalance,
          heartRate: null,
        },
      ],
    ],
  ]);

  await advance(500);
  deliver([createPlayerStatus("owner", 80, new Date(START.getTime() + 500))]);
  deliver([createPlayerStatus("other-owner", 60)]);
  await advance(500);
  deliver([createPlayerStatus("owner", 90, new Date(START.getTime() + 1_000))]);
  // A late state with an older observation does not replace the newer state
  deliver([createPlayerStatus("owner", 85, new Date(START.getTime() + 600))]);
  await advance(900);
  expect(publications).toHaveLength(1);

  await advance(100);
  expect(publications).toHaveLength(2);
  expect(parsePublication(publications[1] ?? []).map(summarize)).toEqual([
    [
      {
        ownerId: "owner",
        capabilityId: CapabilityId.PlayerStatus,
        heartRate: 90,
      },
      {
        ownerId: "other-owner",
        capabilityId: CapabilityId.PlayerStatus,
        heartRate: 60,
      },
    ],
  ]);
});

test("checks the access of all states of an upload in one lookup, and splits the states by their maximum in one event", async () => {
  // The size limit holds more states than the maximum of one event
  const { deliver, publications, setViewers, findWatchingViewers } = setUp({
    maximumEventPayloadBytes: 1_024 * 1_024,
  });

  // A grant only for `player_status`
  setViewers({
    [CapabilityId.PlayerStatus]: [
      { viewerCitizenId: VIEWER_ID, visibleTimeRanges: [UNLIMITED] },
    ],
  });
  deliver([createPlayerStatus("owner", 70), createWalletBalance("owner")]);
  await advance(0);
  // One lookup for all states of the upload
  expect(findWatchingViewers).toHaveBeenCalledTimes(1);
  expect(findWatchingViewers).toHaveBeenCalledWith(expect.anything(), {
    ownerCitizenId: "owner",
    capabilityIds: STATE_CAPABILITY_IDS,
  });
  expect(parsePublication(publications[0] ?? []).map(summarize)).toEqual([
    [
      {
        ownerId: "owner",
        capabilityId: CapabilityId.PlayerStatus,
        heartRate: 70,
      },
    ],
  ]);

  // More owners than one event holds
  const owners = Array.from(
    { length: MAXIMUM_STATE_DELIVERY_EVENT_STATES + 1 },
    (_value, index) => `owner${index}`,
  );
  deliver(owners.map((ownerId) => createPlayerStatus(ownerId, 70)));
  await advance(2_000);
  const events = parsePublication(publications[1] ?? []);
  expect(events.map((states) => states.length)).toEqual([
    MAXIMUM_STATE_DELIVERY_EVENT_STATES,
    1,
  ]);
});

test("reuses the viewers of an owner in the reuse time, thus an ended grant stops the states within the reuse time and the waiting time", async () => {
  const {
    deliver,
    publications,
    setViewers,
    failNextPublications,
    findWatchingViewers,
  } = setUp();
  const at = (milliseconds: number) => new Date(START.getTime() + milliseconds);

  deliver([createPlayerStatus("owner", 70)]);
  await advance(0);
  expect(publications).toHaveLength(1);

  // The grant ends after the lookup, and the realtime server fails for 5 publications
  setViewers({});
  failNextPublications(5);

  // An upload in the reuse time uses the old lookup
  await advance(VIEWER_REUSE_MILLISECONDS - 100);
  deliver([
    createPlayerStatus("owner", 80, at(VIEWER_REUSE_MILLISECONDS - 100)),
  ]);
  await advance(0);
  expect(findWatchingViewers).toHaveBeenCalledTimes(1);

  // The first upload after the reuse time looks up the viewers again
  await advance(200);
  deliver([
    createPlayerStatus("owner", 90, at(VIEWER_REUSE_MILLISECONDS + 100)),
  ]);
  await advance(0);
  expect(findWatchingViewers).toHaveBeenCalledTimes(2);

  // The state of the old lookup waits after the failed publications, until the waiting time ends
  await advance(MAXIMUM_WAITING_MILLISECONDS + 10_000);
  expect(publications).toHaveLength(1);
});
