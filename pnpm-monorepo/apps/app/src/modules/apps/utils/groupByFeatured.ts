import { getAppKey } from "./getAppKey";
import { AppKind, type AppLink } from "./types";

/**
 * Keeps the order of the apps. `featured` and `other` stay complete, so a
 * favorited app shows up twice.
 */
export const groupByFeatured = (
  apps: readonly AppLink[] | null,
  favoriteAppKeys: ReadonlySet<string> = new Set(),
) => {
  const favorites = apps?.filter(
    (app) =>
      app.kind !== AppKind.Redacted && favoriteAppKeys.has(getAppKey(app)),
  );
  const featured = apps?.filter((app) => app.featured);
  const other = apps?.filter((app) => !app.featured);

  return {
    favorites,
    featured,
    other,
  };
};
