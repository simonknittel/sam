"use client";

import { useAppsContext } from "@/modules/apps/components/AppsContext";
import { getAppKey } from "@/modules/apps/utils/getAppKey";
import { groupByFeatured } from "@/modules/apps/utils/groupByFeatured";
import {
  AppKind,
  type AppLink,
  type OpenableAppLink,
} from "@/modules/apps/utils/types";
import { useAuthentication } from "@/modules/auth/hooks/useAuthentication";
import { Link } from "@/modules/common/components/Link";
import { UnreadDot } from "@/modules/common/components/UnreadDot";
import { useBrowserRuntime } from "@/modules/remote-control-program/runtime/useBrowserRuntime";
import { AppId } from "@sam-monorepo/domain";
import clsx from "clsx";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useCmdKContext } from "../CmdK/CmdKContext";
import { Footer } from "../Footer";
import { Account } from "./Account";
import { BarItemContent, barItemClassName } from "./BarItemContent";
import { Create } from "./Create";
import { MobileActionBarFlyout } from "./MobileActionBarFlyout";
import { Notifications } from "./Notifications";
import { Search } from "./Search";

/** The apps of the bar, in this order, if the viewer may open them */
const BAR_APP_IDS: readonly AppId[] = [
  AppId.Dashboard,
  AppId.Events,
  AppId.Tasks,
  AppId.Wiki,
];

interface Props {
  readonly supportHref: string | null;
}

export const MobileActionBarClient = ({ supportHref }: Props) => {
  const authentication = useAuthentication();
  if (!authentication) throw new Error("Unauthorized");

  const { apps, appDotBadgeCounts } = useAppsContext();
  /** The entries of Ctrl+K are the apps that the viewer may open */
  const { appEntries } = useCmdKContext();
  const pathname = usePathname();
  /** The trigger of the sharing popover, which also shows it, is in the flyout */
  const isWaitingForFolderPermission =
    useBrowserRuntime()?.state.isWaitingForFolderPermission ?? false;
  if (!apps) return null;
  const { featured, other } = groupByFeatured(apps);
  const currentApp = findCurrentApp(apps.filter(isLinkedApp), pathname);
  const hasAppDotBadge = Object.values(appDotBadgeCounts).some(
    (count) => count > 0,
  );

  const appEntriesBySlug = new Map(
    appEntries.map((entry) => [entry.slug, entry]),
  );
  const barEntries = BAR_APP_IDS.flatMap(
    (appId) => appEntriesBySlug.get(appId) ?? [],
  );

  const renderAppLinks = (sectionApps: AppLink[]) =>
    sectionApps.filter(isLinkedApp).map((app) => (
      <li key={getAppKey(app)}>
        <AppLink
          app={app}
          isCurrent={app === currentApp}
          pathname={pathname}
          hasUnreadDot={Boolean(appDotBadgeCounts[getAppKey(app)])}
        />
      </li>
    ));

  return (
    <ul className="flex h-full px-1">
      {barEntries.map((entry) => (
        <BarLink
          key={entry.slug}
          href={entry.href}
          icon={entry.icon}
          label={entry.label}
        />
      ))}

      <li className="h-full min-w-fit flex-1 py-1">
        <Notifications />
      </li>

      <li className="h-full min-w-fit flex-1 py-1">
        <MobileActionBarFlyout
          hasUnreadDot={hasAppDotBadge || isWaitingForFolderPermission}
        >
          <Account supportHref={supportHref} />

          <div className="p-4">
            <div className="flex flex-col gap-2">
              <Search />
              <Create />
            </div>

            {featured && (
              <div className="mt-4">
                <p className="pl-2 text-neutral-500">Featured</p>

                <ul className="mt-1">{renderAppLinks(featured)}</ul>
              </div>
            )}

            {other && (
              <div className="mt-4">
                <p className="pl-2 text-neutral-500">Sonstige</p>

                <ul className="mt-2">{renderAppLinks(other)}</ul>
              </div>
            )}
          </div>

          <Footer className="px-8 pt-0 pb-4" />
        </MobileActionBarFlyout>
      </li>
    </ul>
  );
};

interface BarLinkProps {
  readonly href: string;
  readonly icon: ReactNode;
  readonly label: string;
}

const BarLink = ({ href, icon, label }: BarLinkProps) => {
  return (
    <li className="h-full min-w-fit flex-1 py-1">
      <Link href={href} className={barItemClassName}>
        <BarItemContent icon={icon} label={label} />
      </Link>
    </li>
  );
};

const isLinkedApp = (app: AppLink): app is OpenableAppLink =>
  app.kind !== AppKind.Redacted;

/**
 * The current app has the longest address that is a prefix of the pathname,
 * thus a subpage also marks its app.
 */
const findCurrentApp = (apps: readonly OpenableAppLink[], pathname: string) =>
  apps
    .filter((app) => pathname.startsWith(app.href))
    .toSorted((first, second) => second.href.length - first.href.length)
    .at(0);

interface AppLinkProps {
  readonly app: OpenableAppLink;
  readonly isCurrent: boolean;
  readonly pathname: string;
  readonly hasUnreadDot: boolean;
}

const AppLink = ({ app, isCurrent, pathname, hasUnreadDot }: AppLinkProps) => {
  const { href } = app;
  /**
   * "page" only on the start page of the app. On a different page of the
   * app, the link marks the current section of the navigation.
   */
  const ariaCurrent = pathname === href ? "page" : "true";

  return (
    <Link
      href={href}
      aria-current={isCurrent ? ariaCurrent : undefined}
      className={clsx(
        "relative flex items-center gap-1.5 rounded-secondary p-2 before:absolute before:inset-y-3 before:left-0 before:w-0.5 before:rounded-secondary hover:bg-neutral-700 focus-visible:bg-neutral-700 active:bg-neutral-600",
        { "before:bg-interaction-500": isCurrent },
      )}
    >
      {app.name}

      {hasUnreadDot && <UnreadDot />}
    </Link>
  );
};
