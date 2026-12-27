import { APP_TAG_LABELS, type AppTag } from "@sam-monorepo/domain";
import type { AppLink } from "./types";

/** The filters of the app overview that are not a tag */
export enum AppFilterKey {
  All = "all",
  Featured = "featured",
}

export interface AppFilter {
  readonly key: AppFilterKey | AppTag;
  readonly label: string;
}

/** "Alle" is not a filter but the reset, thus it stays ahead of the others */
export const getAppFilters = (apps: readonly AppLink[]): AppFilter[] => {
  const tags = new Set(apps.flatMap((app) => app.tags));

  return [
    { key: AppFilterKey.All, label: "Alle" },
    ...[
      ...(apps.some((app) => app.featured)
        ? [{ key: AppFilterKey.Featured, label: "Featured" }]
        : []),
      ...[...tags].map((tag) => ({ key: tag, label: APP_TAG_LABELS[tag] })),
    ].toSorted((first, second) => first.label.localeCompare(second.label)),
  ];
};

export const matchesAppFilter = (app: AppLink, filterKeys: readonly string[]) =>
  filterKeys.includes(AppFilterKey.All) ||
  (app.featured && filterKeys.includes(AppFilterKey.Featured)) ||
  app.tags.some((tag) => filterKeys.includes(tag));
