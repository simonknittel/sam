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
  STATE_DELIVERY_EVENT_NAME,
  stateDeliveryEventPayloadSchema,
  type CurrentState,
  type PlayerVitalsValue,
} from "@sam-monorepo/domain";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createStateDelivery } from "./stateDelivery.js";

const VIEWER_ID = "viewer";
const START = new Date("2026-11-29T18:00:00.000Z");
const UNLIMITED = { start: null, end: null };
const MAXIMUM_EVENT_PAYLOAD_BYTES = 100 * 1_024;

const PLAYER_VITALS_VALUE: PlayerVitalsValue = {
  health: { current: 100, maximum: 100 },
  oxygen: { current: 1, maximum: 1 },
  hunger: { current: 100, maximum: 100 },
  thirst: { current: 100, maximum: 100 },
  body_temperature: 36.5,
  heart_rate: 70,
  gravity: 1,
  pressure: 1,
  locomotion: GameLocomotion.OnFoot,
  crew_role: 0,
  seat_name: null,
  outside_temperature: 21,
  has_breathable_air: true,
};

const createPlayerVitals = (
  ownerId: string,
  heartRate: number,
  observedAt = START,
): CurrentState => ({
  capability_id: CapabilityId.PlayerVitals,
  capability_version: 1,
  value: { ...PLAYER_VITALS_VALUE, heart_rate: heartRate },
  owner_id: ownerId,
  connector_id: ConnectorId.Grpc,
  observed_at: observedAt.toISOString(),
  received_at: observedAt.toISOString(),
  game_environment: "LIVE",
  game_build: null,
});

const createShipStatus = (ownerId: string): CurrentState => ({
  capability_id: CapabilityId.ShipStatus,
  capability_version: 1,
  value: { vehicle: null },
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
  let viewersByCapability: Partial<Record<CapabilityId, WatchingViewer[]>> = {
    [CapabilityId.PlayerVitals]: [
      { viewerCitizenId: VIEWER_ID, visibleTimeRange: UNLIMITED },
    ],
    [CapabilityId.ShipStatus]: [
      { viewerCitizenId: VIEWER_ID, visibleTimeRange: UNLIMITED },
    ],
  };

  const findWatchingViewers = vi.fn(
    async (_context: ApplicationContext, input: FindWatchingViewersInput) =>
      viewersByCapability[input.capabilityId] ?? [],
  );
  const context = {
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    tracer: trace.getTracer("test"),
    realtime: {
      terminateUserConnections: async () => undefined,
      publishToCitizens: async (events: readonly CitizenRealtimeEvent[]) => {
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
      state.capability_id === CapabilityId.PlayerVitals
        ? state.value.heart_rate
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

  deliver([createPlayerVitals("owner", 70), createShipStatus("owner")]);
  await advance(0);
  expect(
    publications.map(parsePublication).map((events) => events.map(summarize)),
  ).toEqual([
    [
      [
        {
          ownerId: "owner",
          capabilityId: CapabilityId.PlayerVitals,
          heartRate: 70,
        },
        {
          ownerId: "owner",
          capabilityId: CapabilityId.ShipStatus,
          heartRate: null,
        },
      ],
    ],
  ]);

  await advance(500);
  deliver([createPlayerVitals("owner", 80, new Date(START.getTime() + 500))]);
  deliver([createPlayerVitals("other-owner", 60)]);
  await advance(500);
  deliver([createPlayerVitals("owner", 90, new Date(START.getTime() + 1_000))]);
  // A late state with an older observation does not replace the newer state
  deliver([createPlayerVitals("owner", 85, new Date(START.getTime() + 600))]);
  await advance(900);
  expect(publications).toHaveLength(1);

  await advance(100);
  expect(publications).toHaveLength(2);
  expect(parsePublication(publications[1] ?? []).map(summarize)).toEqual([
    [
      {
        ownerId: "owner",
        capabilityId: CapabilityId.PlayerVitals,
        heartRate: 90,
      },
      {
        ownerId: "other-owner",
        capabilityId: CapabilityId.PlayerVitals,
        heartRate: 60,
      },
    ],
  ]);
});

test("checks the access of each capability at each delivery, and splits the states by their maximum in one event", async () => {
  // The size limit holds more states than the maximum of one event
  const { deliver, publications, setViewers, findWatchingViewers } = setUp({
    maximumEventPayloadBytes: 1_024 * 1_024,
  });

  // A grant only for `player_vitals`
  setViewers({
    [CapabilityId.PlayerVitals]: [
      { viewerCitizenId: VIEWER_ID, visibleTimeRange: UNLIMITED },
    ],
  });
  deliver([createPlayerVitals("owner", 70), createShipStatus("owner")]);
  await advance(0);
  expect(findWatchingViewers).toHaveBeenCalledTimes(2);
  expect(parsePublication(publications[0] ?? []).map(summarize)).toEqual([
    [
      {
        ownerId: "owner",
        capabilityId: CapabilityId.PlayerVitals,
        heartRate: 70,
      },
    ],
  ]);

  // More owners than one event holds
  const owners = Array.from(
    { length: MAXIMUM_STATE_DELIVERY_EVENT_STATES + 1 },
    (_value, index) => `owner${index}`,
  );
  deliver(owners.map((ownerId) => createPlayerVitals(ownerId, 70)));
  await advance(2_000);
  const events = parsePublication(publications[1] ?? []);
  expect(events.map((states) => states.length)).toEqual([
    MAXIMUM_STATE_DELIVERY_EVENT_STATES,
    1,
  ]);

  // The grant ends
  setViewers({});
  deliver([createPlayerVitals("owner", 80)]);
  await advance(5_000);
  expect(publications).toHaveLength(2);
});
