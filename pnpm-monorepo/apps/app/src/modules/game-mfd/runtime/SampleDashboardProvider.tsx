"use client";

import {
  CurrentStateStatus,
  type CurrentStateView,
  type StateOfCapability,
} from "@/modules/remote-control-program/consumer/currentStates";
import {
  CAPABILITY_CATALOG,
  CapabilityId,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import { useMemo, type ReactNode } from "react";
import { DashboardGroupsProvider } from "./DashboardGroupsContext";
import { DashboardPagesProvider } from "./DashboardPagesContext";
import {
  DashboardRuntimeProvider,
  type DashboardRuntime,
} from "./DashboardRuntimeContext";
import { GameConnectionStatus } from "./gameConnectionStatus";
import type { GroupCitizen } from "./groupEntries";
import { createSampleGroups } from "./sampleGroups";
import {
  SAMPLE_GAME_SESSION,
  SAMPLE_LOCATION,
  SAMPLE_PLAYER_STATUS,
  SAMPLE_WALLET_BALANCE,
} from "./sampleStates";

const SAMPLE_TIME = new Date(0);

const SAMPLE_VALUES: {
  readonly [Id in StateCapabilityId]: StateOfCapability<Id>["value"];
} = {
  [CapabilityId.PlayerStatus]: SAMPLE_PLAYER_STATUS,
  [CapabilityId.WalletBalance]: SAMPLE_WALLET_BALANCE,
  [CapabilityId.Location]: SAMPLE_LOCATION,
  [CapabilityId.GameSession]: SAMPLE_GAME_SESSION,
};

const getSampleState = <Id extends StateCapabilityId>(
  capabilityId: Id,
): CurrentStateView<Id> => ({
  status: CurrentStateStatus.Current,
  receivedAt: SAMPLE_TIME,
  // TypeScript cannot see that the id and the value belong together
  state: {
    capability_id: capabilityId,
    capability_version: CAPABILITY_CATALOG[capabilityId].version,
    value: SAMPLE_VALUES[capabilityId],
    observed_at: SAMPLE_TIME.toISOString(),
    received_at: SAMPLE_TIME.toISOString(),
  } as unknown as StateOfCapability<Id>,
});

const SAMPLE_RUNTIME: DashboardRuntime = {
  getState: getSampleState,
  status: GameConnectionStatus.Live,
  now: SAMPLE_TIME,
  pendingActionNames: new Set(),
  canRequestAction: () => true,
  // The editor never sends an action
  requestAction: () => Promise.resolve(false),
};

const NO_CITIZENS: readonly GroupCitizen[] = [];

const ignore = () => undefined;

interface Props {
  readonly pages: readonly { readonly id: string; readonly name: string }[];
  readonly currentPageId: string;
  /** The citizens that a group widget can select, with their names */
  readonly groupCitizens?: readonly GroupCitizen[];
  readonly children: ReactNode;
}

/** Shows the widgets with invented values, for the editor and the previews */
export const SampleDashboardProvider = ({
  pages,
  currentPageId,
  groupCitizens = NO_CITIZENS,
  children,
}: Props) => {
  const groups = useMemo(
    () => createSampleGroups(SAMPLE_RUNTIME, groupCitizens),
    [groupCitizens],
  );

  return (
    <DashboardRuntimeProvider value={SAMPLE_RUNTIME}>
      <DashboardGroupsProvider value={groups}>
        <DashboardPagesProvider
          value={{
            pages,
            currentPageId,
            openPage: ignore,
            isAutomatic: false,
            setIsAutomatic: ignore,
          }}
        >
          {children}
        </DashboardPagesProvider>
      </DashboardGroupsProvider>
    </DashboardRuntimeProvider>
  );
};
