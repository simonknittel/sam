import type { ConsumerProblem } from "@/modules/remote-control-program/consumer/consumerProblem";
import type {
  TrpcClient,
  WatchCurrentStatesProcedure,
} from "@/modules/remote-control-program/consumer/CurrentStatesConsumer";
import { useCurrentStates } from "@/modules/remote-control-program/consumer/useCurrentStates";
import { useGameActionRequests } from "@/modules/remote-control-program/hooks/useGameActionRequests";
import {
  listDashboardCapabilityIds,
  type DashboardDocument,
} from "@sam-monorepo/domain";
import { useMemo } from "react";
import { GAME_ACTION_PRESENTATIONS } from "../utils/gameActionPresentations";
import { createCitizenRuntime } from "./citizenRuntime";
import type { DashboardRuntime } from "./DashboardRuntimeContext";
import type { GameConnectionStatus } from "./gameConnectionStatus";

/** The server reads the citizen from the session */
const createGameMfdProcedure =
  (client: TrpcClient): WatchCurrentStatesProcedure =>
  ({ consumer_id, capability_ids, renew_lease }, options) =>
    client.gameMfd.watchCurrentStates.mutate(
      { consumer_id, capability_ids, renew_lease },
      options,
    );

const canRequestOwnAction = () => true;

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
  const { getPendingActionNames, requestAction } = useGameActionRequests({
    getActionLabel: ({ actionName }) =>
      GAME_ACTION_PRESENTATIONS[actionName].label,
  });

  const { runtime, newestValueAt } = createCitizenRuntime({
    citizenName: null,
    capabilityIds,
    getState: (capabilityId) => getState(ownCitizenId, capabilityId),
    now,
    pendingActionNames: getPendingActionNames(ownCitizenId),
    canRequestAction: canRequestOwnAction,
    requestAction: (actionName, holdMilliseconds, options) =>
      requestAction(
        { ownerCitizenId: ownCitizenId, actionName, holdMilliseconds },
        options,
      ),
    isPressBlocked,
  });

  return { runtime, status: runtime.status, newestValueAt, problem };
};
