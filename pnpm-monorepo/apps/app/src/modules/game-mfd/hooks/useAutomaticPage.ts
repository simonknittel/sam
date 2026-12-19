import { CurrentStateStatus } from "@/modules/remote-control-program/consumer/currentStates";
import {
  CapabilityId,
  getDashboardSituation,
  INITIAL_DASHBOARD_SITUATION_TRACKER,
  updateDashboardSituation,
  type DashboardPage,
  type DashboardSituation,
} from "@sam-monorepo/domain";
import { useEffect, useEffectEvent, useRef } from "react";
import type { DashboardRuntime } from "../runtime/DashboardRuntimeContext";

interface Options {
  readonly runtime: DashboardRuntime;
  readonly pages: readonly DashboardPage[];
  readonly isEnabled: boolean;
  readonly onOpenPage: (pageId: string) => void;
}

/**
 * Opens the page of the situation when the situation changes. A page that the
 * user opened stays until then. An old value changes nothing.
 */
export const useAutomaticPage = ({
  runtime,
  pages,
  isEnabled,
  onOpenPage,
}: Options) => {
  const trackerRef = useRef(INITIAL_DASHBOARD_SITUATION_TRACKER);

  const playerStatus = runtime.getState(CapabilityId.PlayerStatus);
  const gameSession = runtime.getState(CapabilityId.GameSession);
  const updatedAt =
    playerStatus.status === CurrentStateStatus.Current
      ? playerStatus.state.received_at
      : null;

  const openPageOf = (situation: DashboardSituation | null) => {
    const page = pages.find(
      ({ situations }) => situation !== null && situations.includes(situation),
    );
    if (page) onOpenPage(page.id);
  };

  const handleUpdate = useEffectEvent(() => {
    if (playerStatus.status !== CurrentStateStatus.Current) return;

    const previousSituation = trackerRef.current.situation;
    trackerRef.current = updateDashboardSituation(
      trackerRef.current,
      getDashboardSituation({
        playerStatus: playerStatus.state.value,
        gameSession:
          gameSession.status === CurrentStateStatus.Current
            ? gameSession.state.value
            : null,
        pageSituations: new Set(pages.flatMap(({ situations }) => situations)),
      }),
    );

    const { situation } = trackerRef.current;
    if (isEnabled && situation !== previousSituation) openPageOf(situation);
  });

  useEffect(() => {
    if (updatedAt !== null) handleUpdate();
  }, [updatedAt]);

  /** For the moment when the user turns on the automatic switching */
  return { openCurrentPage: () => openPageOf(trackerRef.current.situation) };
};
