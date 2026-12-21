import type { CurrentStateView } from "@/modules/remote-control-program/consumer/currentStates";
import type { GameActionRequestOptions } from "@/modules/remote-control-program/hooks/useGameActionRequests";
import type { GameActionName, StateCapabilityId } from "@sam-monorepo/domain";
import { createContext, useContext } from "react";
import type { GameConnectionStatus } from "./gameConnectionStatus";

/**
 * The source of the data of one citizen, and the target of the actions. The
 * widgets know only this interface, thus they work the same with the live
 * data (`useLiveDashboardRuntime()`) and with the sample data of the editor
 * (`SampleDashboardProvider`). A group widget gives each of its citizens a
 * runtime of its own (see `DashboardGroupsContext`).
 */
export interface DashboardRuntime {
  readonly getState: <Id extends StateCapabilityId>(
    capabilityId: Id,
  ) => CurrentStateView<Id>;
  readonly status: GameConnectionStatus;
  /** The time of SAM. It changes each second. */
  readonly now: Date;
  /** The actions whose request runs */
  readonly pendingActionNames: ReadonlySet<string>;
  /** False: no grant for actions of the citizen names the action */
  readonly canRequestAction: (actionName: GameActionName) => boolean;
  /**
   * Resolves to true when the game applied the action. The runtime tells the
   * user about a failure.
   */
  readonly requestAction: (
    actionName: GameActionName,
    holdMilliseconds: number | null,
    options?: GameActionRequestOptions,
  ) => Promise<boolean>;
}

const DashboardRuntimeContext = createContext<DashboardRuntime | null>(null);

export const DashboardRuntimeProvider = DashboardRuntimeContext;

export const useDashboardRuntime = () => {
  const runtime = useContext(DashboardRuntimeContext);
  if (!runtime) throw new Error("A widget needs a dashboard runtime");

  return runtime;
};
