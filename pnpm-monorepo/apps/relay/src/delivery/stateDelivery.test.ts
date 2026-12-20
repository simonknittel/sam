import { trace } from "@opentelemetry/api";
import type {
  ApplicationContext,
  CitizenRealtimeEvent,
  FindWatchingViewersInput,
  WatchingViewer,
} from "@sam-monorepo/application";
import {
  applyCurrentStateChange,
  CAPABILITY_CATALOG,
  CapabilityId,
  CitizenRealtimeChannel,
  ConnectorId,
  FULL_STATE_INTERVAL_MILLISECONDS,
  GameLocomotion,
  GRPC_CONNECTOR,
  LIVE_UPDATE_INTERVALS,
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
import { StateViewers, VIEWER_REUSE_MILLISECONDS } from "../stateViewers.js";
import {
  createStateDelivery,
  DEFAULT_PUBLICATION_INTERVAL_MILLISECONDS,
} from "./stateDelivery.js";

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

/** A viewer of the owner who can read all states */
const createViewer = (
  updateIntervalMilliseconds:
    number | null = LIVE_UPDATE_INTERVALS.slowMilliseconds,
): WatchingViewer => ({
  viewerCitizenId: VIEWER_ID,
  visibleTimeRanges: [UNLIMITED],
  updateIntervalMilliseconds,
  hasLeaseWithoutInterval: updateIntervalMilliseconds === null,
});

type ViewersByCapability = Partial<Record<CapabilityId, WatchingViewer[]>>;

const setUp = ({
  maximumEventPayloadBytes = MAXIMUM_EVENT_PAYLOAD_BYTES,
  viewersByOwner = {},
}: {
  readonly maximumEventPayloadBytes?: number;
  /** By default, the viewer watches all owners at the slow interval */
  readonly viewersByOwner?: Readonly<Record<string, ViewersByCapability>>;
} = {}) => {
  const publications: CitizenRealtimeEvent[][] = [];
  const viewerStates = new Map<string, CurrentState>();
  let failingPublications = 0;
  let isLosingEvents = false;
  let defaultViewers: ViewersByCapability = {
    [CapabilityId.PlayerStatus]: [createViewer()],
    [CapabilityId.WalletBalance]: [createViewer()],
  };

  const findWatchingViewers = vi.fn(
    async (_context: ApplicationContext, input: FindWatchingViewersInput) =>
      new Map(
        input.capabilityIds.map((capabilityId) => [
          capabilityId,
          (viewersByOwner[input.ownerCitizenId] ?? defaultViewers)[
            capabilityId
          ] ?? [],
        ]),
      ),
  );

  /** Applies an event like the consumer client of the browser */
  const receive = ({ data }: CitizenRealtimeEvent) => {
    const { states, changes } = stateDeliveryEventPayloadSchema.parse(data);
    for (const state of states)
      viewerStates.set(`${state.owner_id} ${state.capability_id}`, state);
    for (const change of changes) {
      const key = `${change.owner_id} ${change.capability_id}`;
      const state = viewerStates.get(key);
      const changed = state && applyCurrentStateChange(state, change);
      if (changed) viewerStates.set(key, changed);
    }
  };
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
        if (!isLosingEvents) events.forEach(receive);
      },
    },
  } as Partial<ApplicationContext> as ApplicationContext;

  const delivery = createStateDelivery({
    context,
    maximumEventPayloadBytes,
    viewers: new StateViewers({ context, findWatchingViewers }),
  });

  return {
    delivery,
    publications,
    findWatchingViewers,
    getVisibleState: () =>
      viewerStates.get(`owner ${CapabilityId.PlayerStatus}`),
    /** The heart rate that the viewer sees */
    getVisibleHeartRate: (ownerId = "owner") => {
      const state = viewerStates.get(`${ownerId} ${CapabilityId.PlayerStatus}`);
      return state?.capability_id === CapabilityId.PlayerStatus
        ? state.value.vitals?.heart_rate
        : undefined;
    },
    setViewers: (nextViewers: ViewersByCapability) => {
      defaultViewers = nextViewers;
    },
    failNextPublications: (count: number) => {
      failingPublications = count;
    },
    setLosingEvents: (nextIsLosingEvents: boolean) => {
      isLosingEvents = nextIsLosingEvents;
    },
    deliver: (states: readonly CurrentState[]) => {
      for (const ownerId of new Set(states.map((state) => state.owner_id)))
        delivery.deliver({
          ownerCitizenId: ownerId,
          states: states.filter((state) => state.owner_id === ownerId),
          newestFrameAt: null,
        });
    },
    /** The heart rate of the owner at the current time */
    deliverHeartRate: (heartRate: number, ownerId = "owner") =>
      delivery.deliver({
        ownerCitizenId: ownerId,
        states: [createPlayerStatus(ownerId, heartRate, new Date())],
        newestFrameAt: null,
      }),
  };
};

/** The full states and the changes of each event of one publication */
const summarize = (events: readonly CitizenRealtimeEvent[] = []) =>
  events.map((event) => {
    expect(event.channel).toBe(CitizenRealtimeChannel.RemoteControlProgram);
    expect(event.name).toBe(STATE_DELIVERY_EVENT_NAME);
    expect(event.citizenId).toBe(VIEWER_ID);
    const { states, changes } = stateDeliveryEventPayloadSchema.parse(
      event.data,
    );
    return {
      states: states.map(
        ({ owner_id, capability_id }) => `${owner_id} ${capability_id}`,
      ),
      changes: changes.map((change) => ({
        ownerId: change.owner_id,
        changes: change.changes,
      })),
    };
  });

const advance = (milliseconds: number) =>
  vi.advanceTimersByTimeAsync(milliseconds);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});

afterEach(() => {
  vi.useRealTimers();
});

test("sends the first states at once, then only the changes at the interval of the viewer for each owner, with one publication for all owners", async () => {
  const { fastMilliseconds, slowMilliseconds } = LIVE_UPDATE_INTERVALS;
  const { deliver, deliverHeartRate, publications, getVisibleHeartRate } =
    setUp({
      viewersByOwner: {
        "fast-owner": {
          [CapabilityId.PlayerStatus]: [createViewer(fastMilliseconds)],
          [CapabilityId.WalletBalance]: [createViewer(slowMilliseconds)],
        },
      },
    });

  deliver([
    createPlayerStatus("fast-owner", 70),
    createWalletBalance("fast-owner"),
  ]);
  deliverHeartRate(60);
  await advance(0);
  expect(summarize(publications[0])).toEqual([
    {
      states: ["fast-owner player_status", "fast-owner wallet_balance"],
      changes: [],
    },
  ]);

  // Both owners send each 50 ms
  const sendUntil = async (endMilliseconds: number) => {
    while (Date.now() - START.getTime() < endMilliseconds) {
      await advance(50);
      const time = Date.now() - START.getTime();
      deliverHeartRate(200 + time / 10, "fast-owner");
      deliverHeartRate(500 + time / 10);
    }
    await advance(0);
  };
  await sendUntil(fastMilliseconds);
  expect(publications.slice(1).map(summarize)).toEqual([
    [
      {
        states: ["owner player_status"],
        changes: [
          {
            ownerId: "fast-owner",
            changes: { "vitals.heart_rate": expect.any(Number) },
          },
        ],
      },
    ],
  ]);

  // The slow owner comes again after its own interval
  await sendUntil(fastMilliseconds + slowMilliseconds);
  const changedOwners = publications
    .slice(2)
    .flatMap(summarize)
    .map(({ changes }) => changes.map(({ ownerId }) => ownerId));
  expect(changedOwners).toEqual([
    ["fast-owner"],
    ["fast-owner"],
    ["fast-owner"],
    ["fast-owner", "owner"],
  ]);
  expect(getVisibleHeartRate("owner")).toBeGreaterThan(
    500 + slowMilliseconds / 10,
  );

  // A late state with an older observation does not replace the newer state
  await advance(slowMilliseconds);
  const heartRate = getVisibleHeartRate("owner");
  deliver([createPlayerStatus("owner", 1, START)]);
  await advance(slowMilliseconds);
  expect(getVisibleHeartRate("owner")).toBe(heartRate);
});

test("a state without a change waits for the next full state, which also corrects a lost change", async () => {
  const {
    deliverHeartRate,
    publications,
    getVisibleHeartRate,
    setLosingEvents,
  } = setUp();
  deliverHeartRate(70);
  await advance(2_000);
  expect(publications).toHaveLength(1);

  deliverHeartRate(70);
  await advance(2_000);
  expect(publications).toHaveLength(1);

  setLosingEvents(true);
  deliverHeartRate(80);
  await advance(0);
  expect(publications).toHaveLength(2);
  setLosingEvents(false);
  // The change does not apply without the lost change before it
  await advance(2_000);
  deliverHeartRate(90);
  await advance(0);
  expect(getVisibleHeartRate()).toBe(70);

  // No new state arrives in the meantime
  await advance(FULL_STATE_INTERVAL_MILLISECONDS - 6_000 + 2_000);
  expect(publications).toHaveLength(4);
  expect(summarize(publications[3])).toEqual([
    { states: ["owner player_status"], changes: [] },
  ]);
  expect(getVisibleHeartRate()).toBe(90);

  // The viewer has the full state
  await advance(3 * FULL_STATE_INTERVAL_MILLISECONDS);
  expect(publications).toHaveLength(4);
});

test("the states of a game without changes do not become stale between two blocks of the history lane", async () => {
  const { deliverHeartRate, getVisibleState } = setUp();
  const blockSeconds = GRPC_CONNECTOR.historyBlockMilliseconds / 1_000;

  for (let second = 0; second < 5 * blockSeconds; second++) {
    // The last change is just before a block, thus the full state is not due at the block
    if (second === blockSeconds - 1) deliverHeartRate(80);
    if (second % blockSeconds === 0)
      deliverHeartRate(second < blockSeconds ? 70 : 80);
    await advance(1_000);

    expect(
      Date.now() - Date.parse(getVisibleState()!.received_at),
    ).toBeLessThan(
      CAPABILITY_CATALOG[CapabilityId.PlayerStatus].staleAfterMilliseconds,
    );
  }
});

test("sends the full states again to a viewer with a new watch lease, after a failed publication, and always to a viewer who does not know the changes", async () => {
  const {
    delivery,
    deliverHeartRate,
    publications,
    failNextPublications,
    setViewers,
    getVisibleHeartRate,
  } = setUp();
  const fullState = [{ states: ["owner player_status"], changes: [] }];
  deliverHeartRate(70);
  await advance(100);

  // A second tab of the same viewer
  await delivery.refresh("owner", VIEWER_ID);
  await advance(0);
  expect(publications.map(summarize)).toEqual([fullState, fullState]);

  failNextPublications(1);
  await advance(1_000);
  deliverHeartRate(80);
  await advance(1_000);
  expect(publications).toHaveLength(2);
  await advance(DEFAULT_PUBLICATION_INTERVAL_MILLISECONDS);
  expect(publications.slice(2).map(summarize)).toEqual([fullState]);
  expect(getVisibleHeartRate()).toBe(80);

  setViewers({ [CapabilityId.PlayerStatus]: [createViewer(null)] });
  await advance(VIEWER_REUSE_MILLISECONDS);
  deliverHeartRate(90);
  await advance(DEFAULT_PUBLICATION_INTERVAL_MILLISECONDS);
  expect(publications.slice(3).map(summarize)).toEqual([fullState]);
});

test("checks the access of all states of an upload in one lookup, and splits the states by their maximum in one event", async () => {
  // The size limit holds more states than the maximum of one event
  const { deliver, publications, setViewers, findWatchingViewers } = setUp({
    maximumEventPayloadBytes: 1_024 * 1_024,
  });

  // A grant only for `player_status`
  setViewers({ [CapabilityId.PlayerStatus]: [createViewer()] });
  deliver([createPlayerStatus("owner", 70), createWalletBalance("owner")]);
  await advance(0);
  // One lookup for all states of the upload
  expect(findWatchingViewers).toHaveBeenCalledTimes(1);
  expect(findWatchingViewers).toHaveBeenCalledWith(expect.anything(), {
    ownerCitizenId: "owner",
    capabilityIds: STATE_CAPABILITY_IDS,
  });
  expect(summarize(publications[0])).toEqual([
    { states: ["owner player_status"], changes: [] },
  ]);

  // More owners than one event holds
  const owners = Array.from(
    { length: MAXIMUM_STATE_DELIVERY_EVENT_STATES + 1 },
    (_value, index) => `owner${index}`,
  );
  deliver(owners.map((ownerId) => createPlayerStatus(ownerId, 70)));
  await advance(2_000);
  expect(summarize(publications[1]).map(({ states }) => states.length)).toEqual(
    [MAXIMUM_STATE_DELIVERY_EVENT_STATES, 1],
  );
});

test("a state without access does not go out after a reconnect of the owner without this state", async () => {
  const {
    delivery,
    deliver,
    deliverHeartRate,
    publications,
    setViewers,
    failNextPublications,
  } = setUp();
  failNextPublications(2);
  deliver([createPlayerStatus("owner", 70), createWalletBalance("owner")]);
  await advance(0);
  expect(publications).toEqual([]);

  delivery.removeOwner("owner");
  setViewers({ [CapabilityId.PlayerStatus]: [createViewer()] });
  // The next upload needs a new lookup, and the states still wait after two failed publications
  await advance(VIEWER_REUSE_MILLISECONDS + 100);
  expect(publications).toEqual([]);
  deliverHeartRate(80);
  await advance(FULL_STATE_INTERVAL_MILLISECONDS);
  expect(
    publications.flatMap(summarize).flatMap(({ states }) => states),
  ).not.toContain(`owner ${CapabilityId.WalletBalance}`);
  expect(publications).not.toEqual([]);
});

test("an ended grant stops the states after the reuse time of a lookup, also while the realtime server fails, and the end of the connection stops all timers", async () => {
  const {
    delivery,
    deliverHeartRate,
    publications,
    setViewers,
    failNextPublications,
    findWatchingViewers,
  } = setUp();
  deliverHeartRate(70);
  await advance(0);
  expect(publications).toHaveLength(1);

  setViewers({});
  failNextPublications(5);
  // An upload in the reuse time uses the old lookup
  await advance(VIEWER_REUSE_MILLISECONDS - 100);
  deliverHeartRate(80);
  await advance(0);
  expect(findWatchingViewers).toHaveBeenCalledTimes(1);

  await advance(200);
  deliverHeartRate(90);
  await advance(0);
  expect(findWatchingViewers).toHaveBeenCalledTimes(2);
  await advance(60_000);
  expect(publications).toHaveLength(1);

  setViewers({ [CapabilityId.PlayerStatus]: [createViewer()] });
  deliverHeartRate(100);
  delivery.removeOwner("owner");
  await advance(FULL_STATE_INTERVAL_MILLISECONDS);
  expect(vi.getTimerCount()).toBe(0);
});
