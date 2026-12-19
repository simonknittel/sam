import type { StateOfCapability } from "@/modules/remote-control-program/consumer/currentStates";
import { CapabilityId } from "@sam-monorepo/domain";
import { useDashboardRuntime } from "./DashboardRuntimeContext";

export type PlayerStatusState = StateOfCapability<CapabilityId.PlayerStatus>;

/** The state that has the vehicle, also a stale one. Null without a value. */
export const usePlayerStatusState = (): PlayerStatusState | null =>
  useDashboardRuntime().getState(CapabilityId.PlayerStatus).state;
