"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { Link } from "@/modules/common/components/Link";
import { useStoredValue } from "@/modules/common/utils/useStoredValue";
import type { GameMfdDashboardDetails } from "@sam-monorepo/application";
import clsx from "clsx";
import { parseAsString, useQueryState } from "nuqs";
import { useEffect, useRef } from "react";
import { FaExpand, FaTableList } from "react-icons/fa6";
import { useAutomaticPage } from "../../hooks/useAutomaticPage";
import { useFullscreen } from "../../hooks/useFullscreen";
import { useWakeLock } from "../../hooks/useWakeLock";
import { DashboardPagesProvider } from "../../runtime/DashboardPagesContext";
import { DashboardRuntimeProvider } from "../../runtime/DashboardRuntimeContext";
import {
  GameConnectionStatus,
  useLiveDashboardRuntime,
} from "../../runtime/useLiveDashboardRuntime";
import { GAME_MFD_DASHBOARDS_PATH } from "../../utils/gameMfdPaths";
import { LAST_DASHBOARD_STORAGE_KEY } from "../../utils/lastDashboard";
import { DashboardGrid } from "../DashboardGrid";
import { ConnectionBanner, getBannerText } from "./ConnectionBanner";
import { DashboardToolbarActions } from "./DashboardToolbarActions";
import { ExitFullscreenButton } from "./ExitFullscreenButton";

/** One setting of the browser for all dashboards */
const AUTOMATIC_PAGE_STORAGE_KEY = "game_mfd_is_page_automatic";

/**
 * After an automatic switch or a change of the size of the panel, the finger
 * of the user is possibly on its way to a key that was there before
 */
const PRESS_BLOCK_MILLISECONDS = 500;

export interface DashboardViewProps {
  readonly dashboard: GameMfdDashboardDetails;
  readonly ownCitizenId: string;
}

/** A dashboard with the live data of the viewer */
export const DashboardView = ({
  dashboard,
  ownCitizenId,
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
  const connection = useLiveDashboardRuntime({
    ownCitizenId,
    document: dashboard.document,
    isPressBlocked: () =>
      performance.now() - keysMovedAtRef.current < PRESS_BLOCK_MILLISECONDS,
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

  const hasBanner = getBannerText(connection) !== null;
  useEffect(() => {
    keysMovedAtRef.current = performance.now();
  }, [hasBanner]);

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
          <Button2
            as={Link}
            href={GAME_MFD_DASHBOARDS_PATH}
            variant={Button2Variant.IconOnly}
            tooltip="Alle Dashboards"
          >
            <FaTableList />
          </Button2>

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

      <ConnectionBanner
        connection={connection}
        onBeforeOpenSharingPopover={fullscreen.exit}
      />

      <div className="min-h-0 flex-1">
        <DashboardRuntimeProvider value={connection.runtime}>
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
              accentColor={dashboard.accentColor}
              spacing={dashboard.spacing}
              isStale={connection.status === GameConnectionStatus.Stale}
            />
          </DashboardPagesProvider>
        </DashboardRuntimeProvider>
      </div>
    </div>
  );
};
