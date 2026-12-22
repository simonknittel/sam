"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { useStoredValue } from "@/modules/common/utils/useStoredValue";
import type { GameMfdDashboardDetails } from "@sam-monorepo/application";
import clsx from "clsx";
import { parseAsString, useQueryState } from "nuqs";
import { useEffect, useRef, useState } from "react";
import { FaExpand } from "react-icons/fa6";
import { useAutomaticPage } from "../../hooks/useAutomaticPage";
import { useFullscreen } from "../../hooks/useFullscreen";
import { useWakeLock } from "../../hooks/useWakeLock";
import { DashboardGroupsProvider } from "../../runtime/DashboardGroupsContext";
import { DashboardPagesProvider } from "../../runtime/DashboardPagesContext";
import { DashboardRuntimeProvider } from "../../runtime/DashboardRuntimeContext";
import { GameConnectionStatus } from "../../runtime/gameConnectionStatus";
import type { GroupCitizen } from "../../runtime/groupEntries";
import { useLiveDashboardGroups } from "../../runtime/useLiveDashboardGroups";
import { useLiveDashboardRuntime } from "../../runtime/useLiveDashboardRuntime";
import { LAST_DASHBOARD_STORAGE_KEY } from "../../utils/lastDashboard";
import { DashboardGrid } from "../DashboardGrid";
import { ConnectionBanner, getBannerText } from "./ConnectionBanner";
import { DashboardToolbarActions } from "./DashboardToolbarActions";
import { ExitFullscreenButton } from "./ExitFullscreenButton";

/** One setting of the browser for all dashboards */
const AUTOMATIC_PAGE_STORAGE_KEY = "game_mfd_is_page_automatic";

/**
 * After an automatic switch, the start or the end of the banner, or a change
 * of the citizens of a group widget, the finger of the user is possibly on its
 * way to a key or a button that was there before
 */
const PRESS_BLOCK_MILLISECONDS = 500;

export interface DashboardViewProps {
  readonly dashboard: GameMfdDashboardDetails;
  readonly ownCitizen: GroupCitizen;
}

/**
 * A dashboard with the live data of the viewer, and in its group widgets the
 * live data of the citizens who share with the viewer
 */
export const DashboardView = ({
  dashboard,
  ownCitizen,
}: DashboardViewProps) => {
  const { pages } = dashboard.document;

  // `replace`: the back button leaves the dashboard
  const [pageId, setPageId] = useQueryState("page", parseAsString);
  const page = pages.find(({ id }) => id === pageId) ?? pages[0];
  const [isAutomatic, setIsAutomatic] = useStoredValue(
    AUTOMATIC_PAGE_STORAGE_KEY,
    false,
  );
  const hasSituations = pages.some(({ situations }) => situations.length > 0);

  const fullscreen = useFullscreen();
  useWakeLock(fullscreen.isFullscreen);

  const keysMovedAtRef = useRef(-Infinity);
  const isPressBlocked = () =>
    performance.now() - keysMovedAtRef.current < PRESS_BLOCK_MILLISECONDS;
  const connection = useLiveDashboardRuntime({
    ownCitizenId: ownCitizen.id,
    document: dashboard.document,
    isPressBlocked,
  });
  const groups = useLiveDashboardGroups({
    viewer: ownCitizen,
    page,
    selectedCitizens: dashboard.groupCitizens,
    ownRuntime: connection.runtime,
    isPressBlocked,
  });
  const automaticPage = useAutomaticPage({
    runtime: connection.runtime,
    pages,
    isEnabled: isAutomatic,
    onOpenPage: (newPageId) => {
      if (newPageId === page?.id) return;

      keysMovedAtRef.current = performance.now();
      void setPageId(newPageId);
    },
  });

  const bannerText = getBannerText(connection);
  const [closedBannerText, setClosedBannerText] = useState<string | null>(null);
  // A closed banner comes back when the state of the connection changes
  if (closedBannerText !== null && closedBannerText !== bannerText)
    setClosedBannerText(null);
  const hasBanner = bannerText !== null && bannerText !== closedBannerText;
  useEffect(() => {
    keysMovedAtRef.current = performance.now();
  }, [hasBanner, groups.arrangement]);

  // `/app/game-mfd` opens this dashboard the next time
  useEffect(() => {
    localStorage.setItem(
      LAST_DASHBOARD_STORAGE_KEY,
      JSON.stringify(dashboard.id),
    );
  }, [dashboard.id]);

  // The schema needs at least one page
  if (!page) return null;

  return (
    <div
      // `DefaultLayout` reads this attribute to hide its header
      data-fullscreen={fullscreen.isFullscreen || undefined}
      className={clsx("flex flex-col bg-black", {
        // Above the top bar and the mobile bar
        "fixed inset-0 z-50": fullscreen.isFullscreen,
        "h-[calc(100dvh-64px-48px)] lg:h-[calc(100dvh-112px)]":
          !fullscreen.isFullscreen,
      })}
    >
      {fullscreen.isFullscreen ? (
        <ExitFullscreenButton onExit={fullscreen.exit} />
      ) : (
        <div className="flex items-center gap-2 border-b border-neutral-800 p-2">
          <h1
            className="min-w-0 flex-1 truncate font-mono text-base font-bold uppercase"
            title={dashboard.name}
          >
            {dashboard.name}
          </h1>

          <DashboardToolbarActions dashboard={dashboard} />

          <Button2
            type="button"
            variant={Button2Variant.Secondary}
            onClick={fullscreen.enter}
          >
            <FaExpand />
            <span className="max-md:sr-only">Vollbild</span>
          </Button2>
        </div>
      )}

      <div className="relative isolate min-h-0 flex-1">
        <DashboardRuntimeProvider value={connection.runtime}>
          <DashboardGroupsProvider value={groups}>
            <DashboardPagesProvider
              value={{
                pages,
                currentPageId: page.id,
                openPage: (newPageId) => void setPageId(newPageId),
                isAutomatic: hasSituations ? isAutomatic : null,
                setIsAutomatic: (newIsAutomatic) => {
                  setIsAutomatic(newIsAutomatic);
                  if (newIsAutomatic) automaticPage.openCurrentPage();
                },
              }}
            >
              <DashboardGrid
                page={page}
                spacing={dashboard.spacing}
                isStale={
                  connection.runtime.status === GameConnectionStatus.Stale
                }
              />
            </DashboardPagesProvider>
          </DashboardGroupsProvider>
        </DashboardRuntimeProvider>

        {hasBanner && (
          <ConnectionBanner
            connection={connection}
            onBeforeOpenSharingPopover={fullscreen.exit}
            onClose={() => setClosedBannerText(bannerText)}
          />
        )}
      </div>
    </div>
  );
};
