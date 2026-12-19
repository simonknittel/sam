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
import type { ReactNode } from "react";
import { DashboardPagesProvider } from "./DashboardPagesContext";
import {
  DashboardRuntimeProvider,
  type DashboardRuntime,
} from "./DashboardRuntimeContext";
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
  now: SAMPLE_TIME,
  pendingActionNames: new Set(),
  // The editor never sends an action
  requestAction: () => Promise.resolve(false),
};

const ignore = () => undefined;

interface Props {
  readonly pages: readonly { readonly id: string; readonly name: string }[];
  readonly currentPageId: string;
  readonly children: ReactNode;
}

/** Shows the widgets with invented values, for the editor and the previews */
export const SampleDashboardProvider = ({
  pages,
  currentPageId,
  children,
}: Props) => (
  <DashboardRuntimeProvider value={SAMPLE_RUNTIME}>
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
  </DashboardRuntimeProvider>
);
