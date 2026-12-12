"use client";

import { Badge } from "@/modules/common/components/Badge";
import { Link } from "@/modules/common/components/Link";
import { UnreadDot } from "@/modules/common/components/UnreadDot";
import {
  FavoriteButton,
  FavoriteButtonSize,
} from "@/modules/favorites/components/FavoriteButton";
import { FavoriteSubject } from "@sam-monorepo/domain";
import clsx from "clsx";
import Image from "next/image";
import { FaExternalLinkAlt, FaInfoCircle } from "react-icons/fa";
import { getAppKey } from "../utils/getAppKey";
import { APP_TAG_LABELS, type OpenableAppLink } from "../utils/types";
import { APP_TILE_IMAGE_SIZES } from "./AppTileGrid";
import { useAppsContext } from "./AppsContext";

interface AppFavoriteButtonProps {
  readonly appKey: string;
  readonly appName: string;
}

/** The apps menu and the tiles share the favorites of `AppsContext` */
const AppFavoriteButton = ({ appKey, appName }: AppFavoriteButtonProps) => {
  const { favoriteAppKeys, setAppFavorite } = useAppsContext();

  return (
    <FavoriteButton
      subject={FavoriteSubject.App}
      subjectId={appKey}
      subjectName={appName}
      isFavorite={favoriteAppKeys.has(appKey)}
      size={FavoriteButtonSize.Small}
      onChange={(isFavorite) => setAppFavorite(appKey, isFavorite)}
    />
  );
};

interface Props {
  readonly className?: string;
  readonly app: OpenableAppLink;
  readonly variant?: "default" | "compact";
  readonly onClick?: () => void;
  readonly dotBadgeCount?: number;
  readonly isAboveTheFold?: boolean;
}

/**
 * The tile is a container rather than one big anchor: the star and the about
 * link are interactive in their own right and can't be nested inside it. The
 * navigation link is stretched across the whole tile with a pseudo-element
 * instead, with the two controls stacked above it.
 */
export const AppTile = ({
  className,
  app,
  variant = "default",
  onClick,
  dotBadgeCount = 0,
  isAboveTheFold = false,
}: Props) => {
  const { href, aboutHref, opensExternally } = app;
  const appKey = getAppKey(app);
  const badgeLabels = [
    ...(app.featured ? ["Featured"] : []),
    ...app.tags.map((tag) => APP_TAG_LABELS[tag]),
  ];

  const containerClassName =
    "relative group/app-tile bg-secondary rounded-primary outline outline-transparent outline-offset-4 transition-colors hover:outline-interaction-700 focus-within:outline-interaction-700 active:outline-interaction-500";

  if (variant === "compact") {
    return (
      <li
        className={clsx(
          containerClassName,
          "flex items-center gap-2 p-2 text-xs",
          className,
        )}
      >
        {/* The dot belongs to the name, so it follows it directly instead of
        joining the trailing icons; the leftover space sits behind it. */}
        <div className="flex flex-1 items-center gap-1.5">
          <Link
            href={href}
            className="truncate outline-hidden after:absolute after:inset-0"
            title={app.name}
            onClick={onClick}
          >
            {app.name}
          </Link>

          {dotBadgeCount > 0 && <UnreadDot />}
        </div>

        <div className="relative flex flex-none items-center gap-1.5 text-sm">
          {opensExternally && (
            <FaExternalLinkAlt className="flex-none text-xs text-neutral-500" />
          )}

          {/* Both controls appear together, and only on hover or focus —
          including the star of an already favorited app, so the rows stay
          quiet. They keep their space in the layout and in the accessibility
          tree, so nothing shifts and both stay keyboard reachable. */}
          <div className="flex flex-none items-center gap-1.5 opacity-0 group-focus-within/app-tile:opacity-100 group-hover/app-tile:opacity-100">
            {aboutHref && (
              <Link
                href={aboutHref}
                className="flex-none text-neutral-500 transition-colors hover:text-interaction-500 focus-visible:text-interaction-500"
                title="Über diese App"
                aria-label="Über diese App"
                onClick={onClick}
              >
                <FaInfoCircle />
              </Link>
            )}

            {appKey && <AppFavoriteButton appKey={appKey} appName={app.name} />}
          </div>
        </div>
      </li>
    );
  }

  return (
    <li className={clsx(containerClassName, "flex flex-col", className)}>
      <div className="overflow-hidden rounded-t-primary">
        {app.imageSrc ? (
          <Image
            src={app.imageSrc}
            alt={`Screenshot der ${app.name} App`}
            sizes={APP_TILE_IMAGE_SIZES}
            loading={isAboveTheFold ? "eager" : "lazy"}
            className="aspect-video flex-initial object-cover object-top grayscale transition group-focus-within/app-tile:grayscale-0 group-hover/app-tile:grayscale-0"
          />
        ) : (
          <div className="aspect-video bg-black" />
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-2 sm:p-4">
        <div className="flex items-center gap-2">
          <h2
            title={app.name}
            className="truncate font-mono font-bold uppercase"
          >
            <Link
              href={href}
              className="outline-hidden after:absolute after:inset-0"
            >
              {app.name}
            </Link>
          </h2>

          <div className="relative ml-auto flex flex-none items-center gap-1.5 text-sm">
            {dotBadgeCount > 0 && (
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-interaction-700 opacity-75 motion-reduce:hidden" />
                <span className="relative inline-flex size-2 rounded-full bg-interaction-500" />
              </span>
            )}

            {aboutHref && (
              <Link
                href={aboutHref}
                className="flex-none text-neutral-500 transition-colors hover:text-interaction-500 focus-visible:text-interaction-500"
                title="Über diese App"
                aria-label="Über diese App"
              >
                <FaInfoCircle />
              </Link>
            )}

            {opensExternally && (
              <FaExternalLinkAlt className="flex-none text-neutral-500" />
            )}

            {appKey && <AppFavoriteButton appKey={appKey} appName={app.name} />}
          </div>
        </div>

        {app.description && (
          <p className="flex-1 text-xs text-neutral-400">{app.description}</p>
        )}

        {badgeLabels.length > 0 && (
          <div className="flex flex-wrap gap-0.5">
            {badgeLabels.map((badgeLabel) => (
              <Badge
                key={badgeLabel}
                label="Tag"
                value={badgeLabel}
                className="text-xs"
              />
            ))}
          </div>
        )}
      </div>
    </li>
  );
};
