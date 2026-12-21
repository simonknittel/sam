import {
  CurrentStateStatus,
  type CurrentStateView,
} from "@/modules/remote-control-program/consumer/currentStates";
import type { GameActionRequestOptions } from "@/modules/remote-control-program/hooks/useGameActionRequests";
import {
  CapabilityId,
  isOutsideOfUniverse,
  type GameActionName,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import toast from "react-hot-toast";
import type { DashboardRuntime } from "./DashboardRuntimeContext";
import { GameConnectionStatus } from "./gameConnectionStatus";

/** The states whose values are wrong outside of the universe */
const UNIVERSE_CAPABILITY_IDS: ReadonlySet<StateCapabilityId> = new Set([
  CapabilityId.PlayerStatus,
  CapabilityId.Location,
]);

const NO_VALUE = { status: CurrentStateStatus.NoValue, state: null } as const;

/** The reasons why the runtime does not send an action */
const getRefusedActionText = (
  status: GameConnectionStatus,
  citizenName: string | null,
) => {
  switch (status) {
    case GameConnectionStatus.Stale:
      return citizenName === null
        ? "Keine Verbindung zum Spiel. Die Aktion wurde nicht gesendet."
        : `Keine Verbindung zum Spiel von ${citizenName}. Die Aktion wurde nicht gesendet.`;
    case GameConnectionStatus.NotInUniverse:
      return citizenName === null
        ? "Du bist gerade nicht im Spiel. Die Aktion wurde nicht gesendet."
        : `${citizenName} ist gerade nicht im Spiel. Die Aktion wurde nicht gesendet.`;
    case GameConnectionStatus.Loading:
    case GameConnectionStatus.Live:
    case GameConnectionStatus.NoData:
      return null;
    default:
      throw new Error(`Unknown connection status: ${status satisfies never}`);
  }
};

type StateView = CurrentStateView<StateCapabilityId>;

const getConnectionStatus = (
  views: readonly StateView[],
  isInUniverse: boolean,
) => {
  const hasStatus = (status: CurrentStateStatus) =>
    views.some((view) => view.status === status);

  if (!isInUniverse) return GameConnectionStatus.NotInUniverse;
  if (hasStatus(CurrentStateStatus.Current)) return GameConnectionStatus.Live;
  if (hasStatus(CurrentStateStatus.Stale)) return GameConnectionStatus.Stale;
  if (hasStatus(CurrentStateStatus.Loading))
    return GameConnectionStatus.Loading;
  return GameConnectionStatus.NoData;
};

const getNewestValueAt = (views: readonly StateView[]) => {
  const times = views.flatMap((view) =>
    "receivedAt" in view ? [view.receivedAt.getTime()] : [],
  );

  return times.length > 0 ? new Date(Math.max(...times)) : null;
};

interface Options {
  /** The name in the messages. Null for the viewer. */
  readonly citizenName: string | null;
  /** The watched states of the citizen. They give the connection status. */
  readonly capabilityIds: readonly StateCapabilityId[];
  readonly getState: <Id extends StateCapabilityId>(
    capabilityId: Id,
  ) => CurrentStateView<Id>;
  readonly now: Date;
  readonly pendingActionNames: ReadonlySet<string>;
  readonly canRequestAction: (actionName: GameActionName) => boolean;
  /** Sends the action */
  readonly requestAction: (
    actionName: GameActionName,
    holdMilliseconds: number | null,
    options?: GameActionRequestOptions,
  ) => Promise<boolean>;
  /** True for a moment after an automatic switch of the page */
  readonly isPressBlocked: () => boolean;
}

/**
 * The runtime of one citizen from the watched states: the rule for the main
 * menu and the loading screen, the connection status, and the refusal of the
 * actions for an old game. The viewer and each citizen of a group widget use
 * the same rules.
 */
export const createCitizenRuntime = ({
  citizenName,
  capabilityIds,
  getState,
  now,
  pendingActionNames,
  canRequestAction,
  requestAction,
  isPressBlocked,
}: Options): {
  readonly runtime: DashboardRuntime;
  /** The time of the newest value. Null without a value. */
  readonly newestValueAt: Date | null;
} => {
  const views = capabilityIds.map((capabilityId) => getState(capabilityId));
  const gameSession = getState(CapabilityId.GameSession);
  const isInUniverse = !(
    gameSession.status === CurrentStateStatus.Current &&
    isOutsideOfUniverse(gameSession.state.value.state)
  );
  const status = getConnectionStatus(views, isInUniverse);

  return {
    runtime: {
      getState: (capabilityId) =>
        !isInUniverse && UNIVERSE_CAPABILITY_IDS.has(capabilityId)
          ? NO_VALUE
          : getState(capabilityId),
      status,
      now,
      pendingActionNames,
      canRequestAction,
      requestAction: async (actionName, holdMilliseconds, options = {}) => {
        if (isPressBlocked() || !canRequestAction(actionName)) return false;

        const refusedActionText = getRefusedActionText(status, citizenName);
        if (refusedActionText !== null) {
          // Each press replaces the toast of the press before
          if (options.hasToast ?? true)
            toast.error(refusedActionText, { id: "game_mfd_refused_action" });
          return false;
        }

        return requestAction(actionName, holdMilliseconds, options);
      },
    },
    newestValueAt: getNewestValueAt(views),
  };
};
