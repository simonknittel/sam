import type {
  ChangelogEntrySource,
  TrackedChangelogEntry,
} from "@sam-monorepo/application";
import {
  resolveChangelogMarkdown,
  type ChangelogEntry,
} from "@sam-monorepo/changelog";

const toRequiresAuth = ({
  requiresPermission,
}: ChangelogEntry<unknown>): ChangelogEntrySource["requiresAuth"] =>
  requiresPermission
    ? {
        resource: requiresPermission.resource,
        operation: requiresPermission.action,
      }
    : null;

const toTrackedEntry = (
  entry: ChangelogEntry<unknown>,
): TrackedChangelogEntry => ({
  key: entry.key,
  date: entry.date,
  title: entry.title,
  kind: entry.kind,
  requiresAuth: toRequiresAuth(entry),
});

/** The tracked entries, as the port `ChangelogSource` lists them */
export const toTrackedChangelogEntries = (
  entries: readonly ChangelogEntry<unknown>[],
) => entries.filter((entry) => entry.isTracked).map(toTrackedEntry);

/** All entries, as the port `ChangelogSource` lists them */
export const toChangelogEntrySources = (
  entries: readonly ChangelogEntry<unknown>[],
  baseUrl: URL,
) =>
  entries.map((entry): ChangelogEntrySource => ({
    ...toTrackedEntry(entry),
    apps: entry.apps,
    isTracked: entry.isTracked,
    markdown: resolveChangelogMarkdown(entry.markdown, baseUrl),
  }));
