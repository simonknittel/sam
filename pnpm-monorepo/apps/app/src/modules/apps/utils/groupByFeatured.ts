import { getAppKey } from "./getAppKey";
import type { AppLink } from "./types";

const byName = (first: AppLink, second: AppLink) =>
  first.name.localeCompare(second.name);

/** `featured` and `other` stay complete, so a favorited app shows up twice */
export const groupByFeatured = (
  apps: readonly AppLink[] | null,
  favoriteAppKeys: ReadonlySet<string> = new Set(),
) => {
  const favorites = apps
    ?.filter((app) => {
      const appKey = getAppKey(app);
      return appKey ? favoriteAppKeys.has(appKey) : false;
    })
    .toSorted(byName);
  const featured = apps?.filter((app) => app.featured).toSorted(byName);
  const other = apps?.filter((app) => !app.featured).toSorted(byName);

  return {
    favorites,
    featured,
    other,
  };
};
