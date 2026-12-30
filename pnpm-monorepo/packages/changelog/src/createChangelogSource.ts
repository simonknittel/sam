import { resolveChangelogMarkdown } from "./resolveChangelogMarkdown.js";
import type { ChangelogEntry } from "./types.js";

const toTrackedEntry = ({
  key,
  date,
  title,
  kind,
  requiresPermission,
}: ChangelogEntry<unknown>) => ({
  key,
  date,
  title,
  kind,
  requiresAuth: requiresPermission
    ? {
        resource: requiresPermission.resource,
        operation: requiresPermission.action,
      }
    : null,
});

export interface ChangelogSourceOptions {
  readonly entries: readonly ChangelogEntry<unknown>[];
  /**
   * The public address of the app, for the links of the entries. Only `list()`
   * reads it, because a build without settings has no address.
   */
  readonly baseUrl: string | URL;
}

/**
 * The port `changelog` of the use cases. The entries change only with a
 * deployment, thus each list is made once.
 */
export const createChangelogSource = ({
  entries,
  baseUrl,
}: ChangelogSourceOptions) => {
  const trackedEntries = entries
    .filter(({ isTracked }) => isTracked)
    .map(toTrackedEntry);

  const toSource = (entry: ChangelogEntry<unknown>) => ({
    ...toTrackedEntry(entry),
    apps: entry.apps,
    isTracked: entry.isTracked,
    markdown: resolveChangelogMarkdown(entry.markdown, new URL(baseUrl)),
  });
  let sources: ReturnType<typeof toSource>[] | undefined;

  return {
    list: () => (sources ??= entries.map(toSource)),
    listTrackedEntries: () => trackedEntries,
  };
};
