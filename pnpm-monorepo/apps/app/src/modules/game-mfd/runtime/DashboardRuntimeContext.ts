import type { CurrentStateView } from "@/modules/remote-control-program/consumer/currentStates";
import type { GameActionName, StateCapabilityId } from "@sam-monorepo/domain";
import { createContext, useContext } from "react";

/**
 * The source of the data of a dashboard, and the target of its actions. The
 * widgets know only this interface, thus they work the same with the live
 * data (`useLiveDashboardRuntime()`) and with the sample data of the editor
 * (`SampleDashboardProvider`).
 */
export interface DashboardRuntime {
  readonly getState: <Id extends StateCapabilityId>(
    capabilityId: Id,
  ) => CurrentStateView<Id>;
  /** The time of SAM. It changes each second. */
  readonly now: Date;
  /** The actions whose request runs */
  readonly pendingActionNames: ReadonlySet<string>;
  /**
   * Resolves to true when the game applied the action. The runtime tells the
   * user about a failure.
   */
  readonly requestAction: (
    actionName: GameActionName,
    holdMilliseconds: number | null,
  ) => Promise<boolean>;
}

const DashboardRuntimeContext = createContext<DashboardRuntime | null>(null);

export const DashboardRuntimeProvider = DashboardRuntimeContext;

export const useDashboardRuntime = () => {
  const runtime = useContext(DashboardRuntimeContext);
  if (!runtime) throw new Error("A widget needs a dashboard runtime");

  return runtime;
};
