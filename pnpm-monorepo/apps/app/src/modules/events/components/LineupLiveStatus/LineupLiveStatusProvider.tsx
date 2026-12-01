"use client";

import type {
  CurrentStatesProcedures,
  TrpcClient,
} from "@/modules/remote-control-program/consumer/CurrentStatesConsumer";
import {
  useCurrentStates,
  type CurrentStates,
} from "@/modules/remote-control-program/consumer/useCurrentStates";
import { CapabilityId, type StateCapabilityId } from "@sam-monorepo/domain";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { getWatchedCitizenIds } from "../../utils/lineupLiveStatusCitizens";
import type { PositionType } from "../Position";

/** The lineup shows no wallet balance. The procedures accept only these. */
const LINEUP_CAPABILITY_IDS: readonly StateCapabilityId[] = [
  CapabilityId.PlayerVitals,
  CapabilityId.ShipStatus,
];

/** The procedures of the lineup status (`lineupLiveStatus` of the app router) */
const createLineupProcedures = (
  client: TrpcClient,
): CurrentStatesProcedures => ({
  renewWatchLease: (input, options) =>
    client.lineupLiveStatus.renewWatchLease.mutate(input, options),
  readSnapshot: (input, options) =>
    client.lineupLiveStatus.readSnapshot.query(input, options),
});

/**
 * True in the lineup of an event when the viewer can use the Remote Control
 * Program. A separate context from the states, thus the rows do not render
 * again with each tick of the clock.
 */
const IsLineupLiveStatusShownContext = createContext(false);

const LineupLiveStatusContext = createContext<CurrentStates | null>(null);

interface Props {
  /** See `isLineupLiveStatusVisible()` */
  readonly isShown: boolean;
  readonly positions: readonly PositionType[];
  readonly children: ReactNode;
}

/**
 * The column "Live-Status" of the lineup of an event (see "Lineup status" of
 * `docs/remote-control-program/README.md`): one consumer client of the
 * states for all positions
 */
export const LineupLiveStatusProvider = ({
  isShown,
  positions,
  children,
}: Props) => {
  if (!isShown) return children;

  return (
    <ShownLineupLiveStatusProvider positions={positions}>
      {children}
    </ShownLineupLiveStatusProvider>
  );
};

interface ShownLineupLiveStatusProviderProps {
  readonly positions: readonly PositionType[];
  readonly children: ReactNode;
}

const ShownLineupLiveStatusProvider = ({
  positions,
  children,
}: ShownLineupLiveStatusProviderProps) => {
  const ownerCitizenIds = useMemo(
    () => getWatchedCitizenIds(positions),
    [positions],
  );
  const currentStates = useCurrentStates(
    ownerCitizenIds,
    LINEUP_CAPABILITY_IDS,
    createLineupProcedures,
  );

  return (
    <IsLineupLiveStatusShownContext value={true}>
      <LineupLiveStatusContext value={currentStates}>
        {children}
      </LineupLiveStatusContext>
    </IsLineupLiveStatusShownContext>
  );
};

export const useIsLineupLiveStatusShown = () =>
  useContext(IsLineupLiveStatusShownContext);

export const useLineupLiveStatus = () => {
  const context = useContext(LineupLiveStatusContext);
  if (!context)
    throw new Error("[LineupLiveStatusContext] Provider is missing!");
  return context;
};
