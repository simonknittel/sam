import {
  endWatchLease,
  readOwnLatestRawFrame,
  watchCurrentStates,
} from "@sam-monorepo/application";
import {
  AcknowledgementResult,
  applyCurrentStateChange,
  CapabilityId,
  createUpMessage,
  DownMessageType,
  GameEventType,
  GranteeKind,
  LIVE_UPDATE_INTERVALS,
  LiveUpdateInterval,
  RELAY_LIMITS,
  RelayCloseReason,
  stateDeliveryEventPayloadSchema,
  UpMessageType,
  type CurrentState,
} from "@sam-monorepo/domain";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  CHANGED_SETTINGS_FRAME,
  createShareGrantRow,
  DOWNED_FRAME,
  findStoredGrpcFrames,
  GRPC_ANNOUNCEMENT,
  LOG_FILE_ANNOUNCEMENT,
  PILOT_FRAME,
} from "../../../packages/application/test/remoteControlProgram.js";
import {
  createOwner,
  deleteShareGrants,
  truncateAllTables,
} from "../test/database.js";
import {
  announce,
  connectDesktopCompanion,
  RUNTIME_ID,
  sendLiveFrames,
  uploadGrpcFrameBlock,
} from "../test/desktopCompanion.js";
import { startRelay, type TestRelay } from "../test/relayHarness.js";

type Citizen = Awaited<ReturnType<typeof createOwner>>;
type TestClient = Awaited<ReturnType<typeof connectDesktopCompanion>>;

const { fastMilliseconds, slowMilliseconds } = LIVE_UPDATE_INTERVALS;

let relay: TestRelay;

beforeEach(async () => {
  await truncateAllTables();
  relay = await startRelay();
});

afterEach(async () => {
  await relay.stop();

  // A defect of the relay service shows as an error in its log
  expect(relay.logRecords.filter(({ level }) => level === "error")).toEqual([]);
});

/** The owner with a connected desktop companion whose gRPC connector is on */
const connectOwner = async () => {
  const owner = await createOwner();
  const client = await connectDesktopCompanion(relay, owner);
  await announce(client, GRPC_ANNOUNCEMENT);
  return { owner, client };
};

const createPlayerStatusGrant = (owner: Citizen, viewer: Citizen) =>
  createShareGrantRow(
    owner.citizenId,
    {
      granteeKind: GranteeKind.citizen,
      granteeCitizenId: viewer.citizenId,
    },
    undefined,
    [CapabilityId.PlayerStatus],
  );

/** A page of the viewer that watches the player status of the owner through the app */
const openPage = async (
  viewer: Citizen,
  owner: Citizen,
  updateInterval: LiveUpdateInterval,
) => {
  const consumerId = crypto.randomUUID();
  const actor = relay.createOwnerActor(viewer);
  await watchCurrentStates(relay.createAppContext(), actor, {
    consumer_id: consumerId,
    capability_ids: [CapabilityId.PlayerStatus],
    owner_citizen_ids: [owner.citizenId],
    renew_lease: true,
    update_interval: updateInterval,
  });

  return {
    close: () =>
      endWatchLease(relay.createAppContext(), actor, {
        consumer_id: consumerId,
        capability_ids: [CapabilityId.PlayerStatus],
      }),
  };
};

const findPayloads = (viewer: Citizen) =>
  relay.publishedEvents
    .filter(({ citizenId }) => citizenId === viewer.citizenId)
    .map(({ data }) => stateDeliveryEventPayloadSchema.parse(data));

/** The player status that the browser of the viewer shows */
const getVisiblePlayerStatus = (viewer: Citizen) => {
  let visible: CurrentState | undefined;
  for (const { states, changes } of findPayloads(viewer)) {
    visible = states[0] ?? visible;
    for (const change of changes)
      visible =
        (visible && applyCurrentStateChange(visible, change)) ?? visible;
  }
  return visible?.capability_id === CapabilityId.PlayerStatus
    ? visible.value
    : undefined;
};

/** The intervals of all `live_lane` messages to the runtime */
const getLiveLaneIntervals = (client: TestClient) =>
  client
    .getMessages(DownMessageType.LiveLane)
    .map(({ content }) => content.interval_milliseconds);

const waitForLiveLaneIntervals = (
  client: TestClient,
  intervals: readonly (number | null)[],
  timeout = 2_000,
) =>
  vi.waitFor(() => expect(getLiveLaneIntervals(client)).toEqual(intervals), {
    timeout,
  });

const hasLightsOn = ({ expected }: typeof PILOT_FRAME) =>
  expected.player_status!.vehicle!.has_lights_on;

test("the desktop companion sends live messages only while a viewer with a grant watches, at the interval of the fastest page, and the viewer gets also a value of one single frame", async () => {
  const { owner, client } = await connectOwner();
  // No grant: the fast interval of this page has no effect
  await openPage(await createOwner("stranger"), owner, LiveUpdateInterval.Fast);

  const viewer = await createOwner("viewer");
  await createPlayerStatusGrant(owner, viewer);
  await openPage(viewer, owner, LiveUpdateInterval.Slow);
  await waitForLiveLaneIntervals(client, [slowMilliseconds]);
  await openPage(viewer, owner, LiveUpdateInterval.Fast);
  await waitForLiveLaneIntervals(client, [slowMilliseconds, fastMilliseconds]);

  // The life event is only in the first frame
  sendLiveFrames(client, DOWNED_FRAME.frame, CHANGED_SETTINGS_FRAME.frame);
  const expectedValue = {
    vehicle: { has_lights_on: hasLightsOn(CHANGED_SETTINGS_FRAME) },
    last_life_event: { type: GameEventType.ActorDowned },
  };
  await vi.waitFor(() =>
    expect(getVisiblePlayerStatus(viewer)).toMatchObject(expectedValue),
  );
  await expect(findStoredGrpcFrames()).resolves.toEqual([]);

  // The history lane brings an older frame later
  await expect(
    uploadGrpcFrameBlock(client, PILOT_FRAME.frame, 0, 1_000),
  ).resolves.toMatchObject({ result: AcknowledgementResult.Accepted });
  await expect(findStoredGrpcFrames()).resolves.toHaveLength(1);
  const payloadCount = findPayloads(viewer).length;
  await openPage(viewer, owner, LiveUpdateInterval.Fast);
  await vi.waitFor(() =>
    expect(findPayloads(viewer).length).toBeGreaterThan(payloadCount),
  );
  expect(getVisiblePlayerStatus(viewer)).toMatchObject(expectedValue);

  sendLiveFrames(client, PILOT_FRAME.frame);
  await vi.waitFor(() =>
    expect(getVisiblePlayerStatus(viewer)).toMatchObject({
      vehicle: { has_lights_on: hasLightsOn(PILOT_FRAME) },
    }),
  );
});

test("the end of the last page and the switch of the connector stop the live lane, and only a flood of live messages is an error", async () => {
  const { owner, client } = await connectOwner();
  const page = await openPage(owner, owner, LiveUpdateInterval.Slow);
  await waitForLiveLaneIntervals(client, [slowMilliseconds]);
  const fastPage = await openPage(owner, owner, LiveUpdateInterval.Fast);
  await waitForLiveLaneIntervals(client, [slowMilliseconds, fastMilliseconds]);

  await fastPage.close();
  await page.close();
  await vi.waitFor(
    () => expect(getLiveLaneIntervals(client).at(-1)).toBeNull(),
    { timeout: 2_000 },
  );

  const eventCount = relay.publishedEvents.length;
  for (
    let messageCount = 0;
    messageCount <= RELAY_LIMITS.maximumErrorsPerMinute;
    messageCount++
  )
    sendLiveFrames(client, PILOT_FRAME.frame);
  // The connection stays open
  await expect(
    client.request(createUpMessage(UpMessageType.Heartbeat, {})),
  ).resolves.toMatchObject({ result: AcknowledgementResult.Accepted });
  expect(relay.publishedEvents).toHaveLength(eventCount);

  // The end of the game also ends the lane, else the runtime continues it after the next start without a viewer
  await openPage(owner, owner, LiveUpdateInterval.Fast);
  const intervals = [...getLiveLaneIntervals(client), fastMilliseconds];
  await waitForLiveLaneIntervals(client, intervals);
  await announce(client, LOG_FILE_ANNOUNCEMENT);
  await waitForLiveLaneIntervals(client, [...intervals, null]);
  await announce(client, GRPC_ANNOUNCEMENT);
  await waitForLiveLaneIntervals(client, [
    ...intervals,
    null,
    fastMilliseconds,
  ]);

  for (let messageCount = 0; messageCount < 50; messageCount++)
    sendLiveFrames(client, PILOT_FRAME.frame);
  await expect(
    client.waitForMessage(DownMessageType.Close),
  ).resolves.toMatchObject({
    content: { reason: RelayCloseReason.TooManyErrors },
  });
}, 20_000);

test("an ended grant stops the live lane and the data within seconds, also when the app tells nothing", async () => {
  const { owner, client } = await connectOwner();
  const viewer = await createOwner("viewer");
  await createPlayerStatusGrant(owner, viewer);
  await openPage(viewer, owner, LiveUpdateInterval.Slow);
  await waitForLiveLaneIntervals(client, [slowMilliseconds]);
  sendLiveFrames(client, PILOT_FRAME.frame);
  await vi.waitFor(() => expect(getVisiblePlayerStatus(viewer)).toBeDefined());

  await deleteShareGrants(owner.citizenId);
  await waitForLiveLaneIntervals(client, [slowMilliseconds, null], 6_000);

  const eventCount = relay.publishedEvents.length;
  await uploadGrpcFrameBlock(client, CHANGED_SETTINGS_FRAME.frame, 0);
  await relay.stop();
  expect(relay.publishedEvents).toHaveLength(eventCount);
}, 20_000);

test("a new page of a viewer who already watches the owner gets the full states at once, and two pages get each change once", async () => {
  const { owner, client } = await connectOwner();
  await openPage(owner, owner, LiveUpdateInterval.Fast);
  await waitForLiveLaneIntervals(client, [fastMilliseconds]);
  sendLiveFrames(client, PILOT_FRAME.frame);
  await vi.waitFor(() => expect(findPayloads(owner)).toHaveLength(1));

  // A second tab, without a new message of the runtime
  await openPage(owner, owner, LiveUpdateInterval.Fast);
  await vi.waitFor(() => expect(findPayloads(owner)).toHaveLength(2));
  expect(findPayloads(owner)[1]).toMatchObject({
    states: [{ capability_id: CapabilityId.PlayerStatus }],
    changes: [],
  });

  sendLiveFrames(client, CHANGED_SETTINGS_FRAME.frame);
  await vi.waitFor(() => expect(findPayloads(owner)).toHaveLength(3));
  expect(findPayloads(owner)[2]).toMatchObject({
    states: [],
    changes: [{ capability_id: CapabilityId.PlayerStatus }],
  });
  expect(getVisiblePlayerStatus(owner)?.vehicle?.has_lights_on).toBe(
    hasLightsOn(CHANGED_SETTINGS_FRAME),
  );
  // A second delivery of the change would come with the next interval
  sendLiveFrames(client, CHANGED_SETTINGS_FRAME.frame, PILOT_FRAME.frame);
  await vi.waitFor(() => expect(findPayloads(owner)).toHaveLength(4));
  expect(findPayloads(owner)[3]?.changes).toHaveLength(1);
});

test("only the owner reads the newest live frame from the memory of the relay service, and only while the live lane is on", async () => {
  const { owner, client } = await connectOwner();
  const viewer = await createOwner("viewer");
  await createPlayerStatusGrant(owner, viewer);
  const page = await openPage(viewer, owner, LiveUpdateInterval.Slow);
  await waitForLiveLaneIntervals(client, [slowMilliseconds]);
  const readRawFrame = async (citizen: Citizen) =>
    (
      await readOwnLatestRawFrame(
        relay.createAppContext(),
        relay.createOwnerActor(citizen),
      )
    ).frame;
  await expect(readRawFrame(owner)).resolves.toBeNull();

  sendLiveFrames(client, PILOT_FRAME.frame, CHANGED_SETTINGS_FRAME.frame);
  await vi.waitFor(async () =>
    expect(await readRawFrame(owner)).toMatchObject({
      runtimeId: RUNTIME_ID,
      decodeError: null,
    }),
  );
  const liveFrame = await relay
    .createAppContext()
    .relay!.readNewestLiveFrame(owner.citizenId);
  expect(Buffer.from(liveFrame!.bytes).toString("base64")).toBe(
    CHANGED_SETTINGS_FRAME.frame,
  );
  await expect(readRawFrame(viewer)).resolves.toBeNull();

  await page.close();
  await waitForLiveLaneIntervals(client, [slowMilliseconds, null], 4_000);
  await expect(readRawFrame(owner)).resolves.toBeNull();
}, 20_000);
