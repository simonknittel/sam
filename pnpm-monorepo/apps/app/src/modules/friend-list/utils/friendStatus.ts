import {
  CurrentStateStatus,
  type CurrentStateView,
} from "@/modules/remote-control-program/consumer/currentStates";
import {
  GameSessionState,
  type CapabilityId,
  type GameDebugInfo,
  type LocationValue,
  type PlayerStatusValue,
  type TrackedContract,
  type VehicleStatus,
} from "@sam-monorepo/domain";

/** The states of one citizen, as the consumer client gives them */
export interface FriendStateViews {
  readonly playerStatus: CurrentStateView<CapabilityId.PlayerStatus>;
  readonly location: CurrentStateView<CapabilityId.Location>;
  readonly gameSession: CurrentStateView<CapabilityId.GameSession>;
}

/**
 * What an active citizen does now. A value is null when the citizen does not
 * share it or the game does not give it: the list does not tell the two
 * cases apart, like the lineup status.
 */
export interface FriendActivity {
  /** A raw value (see `GameSessionState`) */
  readonly sessionState: number | null;
  /** For example `LIVE` */
  readonly gameEnvironment: string | null;
  /** The name of the game, for example `pub_euw1b_9873572_100` */
  readonly shard: string | null;
  /**
   * Of the server to which the game of the citizen is connected. A shard can
   * have more than one server, thus the citizens of one shard can have
   * different values.
   */
  readonly serverFramesPerSecond: number | null;
  /** From the system down to the area. Empty without a location. */
  readonly locations: LocationValue["locations"];
  /**
   * The powered vehicle in which the citizen sits. The game gives no vehicle
   * to a citizen who walks around in a ship.
   */
  readonly vehicle: Pick<VehicleStatus, "name" | "type"> | null;
  /** A raw value (see `GameLocomotion`). Null in a vehicle. */
  readonly locomotion: number | null;
  readonly contract: TrackedContract | null;
}

export interface FriendStatus {
  /** Null for a citizen whose game sends no data now */
  readonly activity: FriendActivity | null;
  /** The arrival of the newest stale value. Null without one. */
  readonly lastSeenAt: Date | null;
}

const getCurrentValue = <Id extends FriendCapabilityId>(
  view: CurrentStateView<Id>,
) => (view.status === CurrentStateStatus.Current ? view.state : null);

type FriendCapabilityId =
  CapabilityId.PlayerStatus | CapabilityId.Location | CapabilityId.GameSession;

/** The last values of the universe stay current for a short time in the main menu */
const isOutsideOfUniverse = (sessionState: number | null) =>
  sessionState === GameSessionState.FrontEnd ||
  sessionState === GameSessionState.Loading;

const getLastSeenAt = (
  views: readonly CurrentStateView<FriendCapabilityId>[],
) =>
  views.reduce<Date | null>(
    (latest, view) =>
      view.state !== null && (latest === null || view.receivedAt > latest)
        ? view.receivedAt
        : latest,
    null,
  );

const getUniverseActivity = (
  playerStatus: PlayerStatusValue | null,
  location: LocationValue | null,
) => ({
  locations: location?.locations ?? [],
  vehicle: playerStatus?.vehicle ?? null,
  locomotion: playerStatus?.vehicle
    ? null
    : (playerStatus?.vitals?.locomotion ?? null),
  contract: playerStatus?.tracked_contract ?? null,
});

const getServerActivity = (debugInfo: GameDebugInfo | null) => ({
  shard: debugInfo?.shard ?? null,
  // The mapping gives 0 when the game does not tell the value
  serverFramesPerSecond:
    debugInfo && debugInfo.server_frames_per_second > 0
      ? debugInfo.server_frames_per_second
      : null,
});

/** Derives the status of one citizen from the values that the viewer can read */
export const getFriendStatus = ({
  playerStatus,
  location,
  gameSession,
}: FriendStateViews): FriendStatus => {
  const currentPlayerStatus = getCurrentValue(playerStatus);
  const currentLocation = getCurrentValue(location);
  const currentGameSession = getCurrentValue(gameSession);

  const newestState =
    currentGameSession ?? currentPlayerStatus ?? currentLocation;
  if (newestState === null)
    return {
      activity: null,
      lastSeenAt: getLastSeenAt([playerStatus, location, gameSession]),
    };

  const sessionState = currentGameSession?.value.state ?? null;
  const isInUniverse = !isOutsideOfUniverse(sessionState);

  return {
    activity: {
      sessionState,
      gameEnvironment: newestState.game_environment,
      ...getServerActivity(
        isInUniverse ? (currentGameSession?.value.debug ?? null) : null,
      ),
      ...getUniverseActivity(
        isInUniverse ? (currentPlayerStatus?.value ?? null) : null,
        isInUniverse ? (currentLocation?.value ?? null) : null,
      ),
    },
    lastSeenAt: null,
  };
};

/** The first snapshot of the citizen is missing */
export const isFriendStatusLoading = ({
  playerStatus,
  location,
  gameSession,
}: FriendStateViews) =>
  [playerStatus, location, gameSession].every(
    ({ status }) => status === CurrentStateStatus.Loading,
  );
