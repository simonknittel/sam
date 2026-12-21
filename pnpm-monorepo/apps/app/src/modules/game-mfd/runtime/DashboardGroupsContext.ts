import type { DashboardGroupWidget } from "@sam-monorepo/domain";
import { createContext, useContext } from "react";
import type { DashboardRuntime } from "./DashboardRuntimeContext";
import type {
  GroupCitizen,
  GroupEntryKind,
  GroupListStatus,
} from "./groupEntries";

export interface DashboardGroupEntry {
  readonly kind: GroupEntryKind;
  readonly citizen: GroupCitizen;
  /** Null for a citizen without access (`GroupEntryKind.NoAccess`) */
  readonly runtime: DashboardRuntime | null;
}

export interface DashboardGroupEntries {
  readonly status: GroupListStatus;
  readonly entries: readonly DashboardGroupEntry[];
}

/**
 * The citizens of the group widgets, each with a runtime of its own. The view
 * gives the live data (`useLiveDashboardGroups()`), the editor and the
 * previews give sample data (`SampleDashboardProvider`).
 */
export interface DashboardGroups {
  readonly getEntries: (widget: DashboardGroupWidget) => DashboardGroupEntries;
  /** True for a moment after an automatic switch of the page */
  readonly isPressBlocked: () => boolean;
}

const DashboardGroupsContext = createContext<DashboardGroups | null>(null);

export const DashboardGroupsProvider = DashboardGroupsContext;

export const useDashboardGroups = () => {
  const groups = useContext(DashboardGroupsContext);
  if (!groups) throw new Error("A group widget needs the dashboard groups");

  return groups;
};
