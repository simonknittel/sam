"use client";

import { useAppsContext } from "@/modules/apps/components/AppsContext";
import { AppTile } from "@/modules/apps/components/AppTile";
import { AppTileGrid } from "@/modules/apps/components/AppTileGrid";
import { RedactedAppTile } from "@/modules/apps/components/RedactedAppTile";
import { getAppKey, getAppListKey } from "@/modules/apps/utils/getAppKey";
import { groupByFeatured } from "@/modules/apps/utils/groupByFeatured";
import { AppKind, type AppLink } from "@/modules/apps/utils/types";
import { Link } from "@/modules/common/components/Link";
import {
  PopoverBaseUI,
  usePopoverBaseUI,
} from "@/modules/common/components/PopoverBaseUI";
import { UnreadDot } from "@/modules/common/components/UnreadDot";
import clsx from "clsx";
import { AiFillAppstore } from "react-icons/ai";

interface Props {
  readonly className?: string;
}

export const Apps = ({ className }: Props) => {
  const { apps, appDotBadgeCounts } = useAppsContext();
  if (!apps) return null;

  const hasDotBadge = Object.values(appDotBadgeCounts).some(
    (count) => count > 0,
  );

  return (
    <PopoverBaseUI
      title="Apps"
      trigger={
        <>
          <AiFillAppstore className="text-xl" />

          <span className="relative top-px font-mono text-xs leading-px uppercase">
            Apps
          </span>

          {hasDotBadge && <UnreadDot className="ml-1" />}
        </>
      }
      triggerClassName={clsx(
        "inline-flex h-full cursor-pointer items-center gap-1 rounded-l-primary border-r border-neutral-700 px-6 text-neutral-500 hover:bg-tertiary focus-visible:bg-tertiary",
        className,
      )}
      /**
       * The max height is a safety net for short viewports only — at normal
       * sizes the popover is shorter than the space Base UI reports.
       */
      childrenClassName="max-h-(--available-height) w-120 overflow-y-auto"
    >
      <PopoverChildren />
    </PopoverBaseUI>
  );
};

const PopoverChildren = () => {
  const { closePopover } = usePopoverBaseUI();
  const { apps, appDotBadgeCounts, favoriteAppKeys } = useAppsContext();

  const { favorites, featured, other } = groupByFeatured(apps, favoriteAppKeys);
  const hasFavorites = Boolean(favorites && favorites.length > 0);

  return (
    <>
      {favorites && hasFavorites && (
        <AppsSection
          title="Favoriten"
          apps={favorites}
          appDotBadgeCounts={appDotBadgeCounts}
          onNavigate={closePopover}
        />
      )}

      {featured && (
        <AppsSection
          title="Featured"
          apps={featured}
          appDotBadgeCounts={appDotBadgeCounts}
          onNavigate={closePopover}
          className={clsx({ "mt-4": hasFavorites })}
        />
      )}

      {other && (
        <AppsSection
          title="Weitere"
          apps={other}
          appDotBadgeCounts={appDotBadgeCounts}
          onNavigate={closePopover}
          className="mt-4"
        />
      )}

      <div className="flex justify-center">
        <Link
          href="/app/apps"
          className="-mb-4 p-4 font-mono text-sm text-interaction-500 uppercase hover:underline focus-visible:underline"
          onClick={closePopover}
        >
          Alle Apps
        </Link>
      </div>
    </>
  );
};

interface AppsSectionProps {
  readonly className?: string;
  readonly title: string;
  readonly apps: AppLink[];
  readonly appDotBadgeCounts: Record<string, number>;
  readonly onNavigate: () => void;
}

const AppsSection = ({
  className,
  title,
  apps,
  appDotBadgeCounts,
  onNavigate,
}: AppsSectionProps) => {
  return (
    <div className={className}>
      <p className="text-center font-mono text-sm font-bold uppercase">
        {title}
      </p>

      <AppTileGrid variant="compact" className="mt-2">
        {apps.map((app) =>
          app.kind === AppKind.Redacted ? (
            <RedactedAppTile
              key={getAppListKey(app)}
              appId={app.id}
              variant="compact"
            />
          ) : (
            <AppTile
              key={getAppListKey(app)}
              app={app}
              variant="compact"
              onClick={onNavigate}
              dotBadgeCount={appDotBadgeCounts[getAppKey(app)]}
            />
          ),
        )}
      </AppTileGrid>
    </div>
  );
};
