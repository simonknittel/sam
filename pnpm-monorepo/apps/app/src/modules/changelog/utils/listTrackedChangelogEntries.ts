import { CHANGELOG_ENTRIES } from "@/modules/changelog/changelogEntries";
import type { TrackedChangelogEntry } from "@sam-monorepo/application";
import { toChangelogRequiresAuth } from "./toChangelogRequiresAuth";

/** The entries change only with a deployment, thus the list is built once */
const TRACKED_CHANGELOG_ENTRIES: readonly TrackedChangelogEntry[] =
  CHANGELOG_ENTRIES.filter((entry) => entry.isTracked).map((entry) => ({
    key: entry.key,
    date: entry.date,
    title: entry.title,
    kind: entry.kind,
    requiresAuth: toChangelogRequiresAuth(entry),
  }));

/** All tracked entries, without the cutoff and the permissions of the viewer */
export const listTrackedChangelogEntries = () => TRACKED_CHANGELOG_ENTRIES;
