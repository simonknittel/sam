"use client";

import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  GAME_MFD_DASHBOARDS_PATH,
  getGameMfdDashboardPath,
} from "../../utils/gameMfdPaths";
import { findLastDashboardId } from "../../utils/lastDashboard";

interface Props {
  /** The dashboards that the viewer can see */
  readonly dashboardIds: readonly string[];
}

/**
 * Opens the last dashboard of this browser. When the viewer cannot see it
 * any more, or without one, it opens the list.
 */
export const LastDashboardRedirect = ({ dashboardIds }: Props) => {
  const router = useRouter();

  useEffect(() => {
    const lastDashboardId = findLastDashboardId(dashboardIds);

    // `replace`: the back button does not come back to this page
    router.replace(
      lastDashboardId
        ? getGameMfdDashboardPath(lastDashboardId)
        : GAME_MFD_DASHBOARDS_PATH,
    );
  }, [dashboardIds, router]);

  return (
    <div className="flex justify-center p-8">
      <AsciiSpinner className="text-5xl text-neutral-500" />
    </div>
  );
};
