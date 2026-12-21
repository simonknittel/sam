import {
  CurrentStateStatus,
  type CurrentStateView,
  type PresenceStateViews,
  type StateOfCapability,
} from "@/modules/remote-control-program/consumer/currentStates";
import {
  CapabilityId,
  ConnectorId,
  GameLocomotion,
  GameSessionState,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import { expect, test } from "vitest";
import { getFriendStatus } from "./friendStatus";

const RECEIVED_AT = new Date("2026-12-18T20:00:00.000Z");

const NOT_SHARED = {
  status: CurrentStateStatus.NotShared,
  state: null,
} as const;

/** Only the parts of the values that the friend list reads */
const createView = <Id extends StateCapabilityId>(
  capabilityId: Id,
  value: unknown,
  {
    status = CurrentStateStatus.Current,
    receivedAt = RECEIVED_AT,
  }: {
    readonly status?: CurrentStateStatus.Current | CurrentStateStatus.Stale;
    readonly receivedAt?: Date;
  } = {},
): CurrentStateView<Id> => ({
  status,
  receivedAt,
  state: {
    capability_id: capabilityId,
    value,
    game_environment: "LIVE",
    connector_id: ConnectorId.Grpc,
    received_at: receivedAt.toISOString(),
  } as unknown as StateOfCapability<Id>,
});

const CONTRACT = { title: "Example Delivery Contract" };
const LOCATIONS = [
  { id: "NyxSolarSystem", name: "Nyx System" },
  { id: "Nyx_Levski", name: "Levski" },
];
const SHARD = "pub_euw1b_9873572_100";

const createViews = (
  sessionState: GameSessionState,
  vehicle: { name: string; type: number } | null,
  serverFramesPerSecond = 12.5,
): PresenceStateViews => ({
  playerStatus: createView(CapabilityId.PlayerStatus, {
    vitals: {
      locomotion: vehicle ? GameLocomotion.Seated : GameLocomotion.OnFoot,
    },
    vehicle,
    tracked_contract: CONTRACT,
  }),
  location: createView(CapabilityId.Location, { locations: LOCATIONS }),
  gameSession: createView(CapabilityId.GameSession, {
    state: sessionState,
    debug: { shard: SHARD, server_frames_per_second: serverFramesPerSecond },
  }),
});

test("a player in the universe has all values, in a ship and on foot", () => {
  const ship = { name: "RSI Apollo Medivac", type: 1 };

  expect(getFriendStatus(createViews(GameSessionState.InGame, ship))).toEqual({
    activity: {
      sessionState: GameSessionState.InGame,
      gameEnvironment: "LIVE",
      shard: SHARD,
      serverFramesPerSecond: 12.5,
      locations: LOCATIONS,
      vehicle: ship,
      locomotion: null,
      contract: CONTRACT,
    },
    lastSeenAt: null,
  });
  expect(
    getFriendStatus(createViews(GameSessionState.InGame, null)).activity,
  ).toMatchObject({ vehicle: null, locomotion: GameLocomotion.OnFoot });
});

test("a server value of 0 is a missing value", () => {
  expect(
    getFriendStatus(createViews(GameSessionState.InGame, null, 0)).activity,
  ).toMatchObject({ shard: SHARD, serverFramesPerSecond: null });
});

test("the main menu hides the last values of the universe", () => {
  expect(
    getFriendStatus(createViews(GameSessionState.FrontEnd, null)).activity,
  ).toEqual({
    sessionState: GameSessionState.FrontEnd,
    gameEnvironment: "LIVE",
    shard: null,
    serverFramesPerSecond: null,
    locations: [],
    vehicle: null,
    locomotion: null,
    contract: null,
  });
});

test("a player who shares only the location is active without a session state", () => {
  expect(
    getFriendStatus({
      playerStatus: NOT_SHARED,
      location: createView(CapabilityId.Location, { locations: LOCATIONS }),
      gameSession: NOT_SHARED,
    }).activity,
  ).toMatchObject({
    sessionState: null,
    gameEnvironment: "LIVE",
    locations: LOCATIONS,
  });
});

test("only stale values give the time of the newest one and no activity", () => {
  const newest = new Date(RECEIVED_AT.getTime() + 60_000);

  expect(
    getFriendStatus({
      playerStatus: NOT_SHARED,
      location: createView(
        CapabilityId.Location,
        { locations: LOCATIONS },
        { status: CurrentStateStatus.Stale },
      ),
      gameSession: createView(
        CapabilityId.GameSession,
        { state: GameSessionState.InGame, debug: null },
        { status: CurrentStateStatus.Stale, receivedAt: newest },
      ),
    }),
  ).toEqual({ activity: null, lastSeenAt: newest });
});
