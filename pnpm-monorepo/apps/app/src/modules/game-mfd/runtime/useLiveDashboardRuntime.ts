import type { ConsumerProblem } from "@/modules/remote-control-program/consumer/consumerProblem";
import {
  CurrentStateStatus,
  type CurrentStateView,
} from "@/modules/remote-control-program/consumer/currentStates";
import type {
  TrpcClient,
  WatchCurrentStatesProcedure,
} from "@/modules/remote-control-program/consumer/CurrentStatesConsumer";
import { useCurrentStates } from "@/modules/remote-control-program/consumer/useCurrentStates";
import { useGameActionRequests } from "@/modules/remote-control-program/hooks/useGameActionRequests";
import {
  listDashboardCapabilityIds,
  type DashboardDocument,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import { useMemo } from "react";
import toast from "react-hot-toast";
import { GAME_ACTION_PRESENTATIONS } from "../utils/gameActionPresentations";
import type { DashboardRuntime } from "./DashboardRuntimeContext";

export enum GameConnectionStatus {
  Loading = "loading",
  Live = "live",
  /** All values are old: the game or the desktop companion stopped */
  Stale = "stale",
  /** The relay has no values */
  NoData = "no_data",
}

/** The server reads the citizen from the session */
const createGameMfdProcedure =
  (client: TrpcClient): WatchCurrentStatesProcedure =>
  ({ consumer_id, capability_ids, renew_lease }, options) =>
    client.gameMfd.watchCurrentStates.mutate(
      { consumer_id, capability_ids, renew_lease },
      options,
    );

interface Options {
  readonly ownCitizenId: string;
  readonly document: DashboardDocument;
  /** True for a moment after an automatic switch of the page */
  readonly isPressBlocked: () => boolean;
}

export interface LiveDashboardRuntime {
  readonly runtime: DashboardRuntime;
  readonly status: GameConnectionStatus;
  /** The time of the newest value. Null without a value. */
  readonly newestValueAt: Date | null;
  readonly problem: ConsumerProblem | null;
}

/**
 * The live data of the own game, and the actions in it. Use it once for each
 * dashboard (see `useCurrentStates()`).
 */
export const useLiveDashboardRuntime = ({
  ownCitizenId,
  document,
  isPressBlocked,
}: Options): LiveDashboardRuntime => {
  const ownerCitizenIds = useMemo(() => [ownCitizenId], [ownCitizenId]);
  const capabilityIds = useMemo(
    () => listDashboardCapabilityIds(document),
    [document],
  );
  const { getState, now, problem } = useCurrentStates(
    ownerCitizenIds,
    capabilityIds,
    createGameMfdProcedure,
  );
  const { pendingActionNames, requestAction } = useGameActionRequests({
    ownerCitizenId: ownCitizenId,
    getActionLabel: (actionName) => GAME_ACTION_PRESENTATIONS[actionName].label,
  });

  const views = capabilityIds.map((capabilityId) =>
    getState(ownCitizenId, capabilityId),
  );
  const status = getConnectionStatus(views);

  return {
    runtime: {
      getState: (capabilityId) => getState(ownCitizenId, capabilityId),
      now,
      pendingActionNames,
      requestAction: async (actionName, holdMilliseconds) => {
        if (isPressBlocked()) return false;
        if (status === GameConnectionStatus.Stale) {
          toast.error(
            "Keine Verbindung zum Spiel. Die Aktion wurde nicht gesendet.",
            // Each press replaces the toast of the press before
            { id: "game_mfd_not_connected" },
          );
          return false;
        }

        return requestAction(actionName, holdMilliseconds);
      },
    },
    status,
    newestValueAt: getNewestValueAt(views),
    problem,
  };
};

type StateView = CurrentStateView<StateCapabilityId>;

const getConnectionStatus = (views: readonly StateView[]) => {
  const hasStatus = (status: CurrentStateStatus) =>
    views.some((view) => view.status === status);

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
