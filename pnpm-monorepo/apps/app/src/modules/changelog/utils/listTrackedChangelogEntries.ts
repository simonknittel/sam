import { CHANGELOG_ENTRIES } from "@/modules/changelog/changelogEntries";
import { toTrackedChangelogEntries } from "@sam-monorepo/infrastructure";

/** The entries change only with a deployment, thus the list is built once */
const TRACKED_CHANGELOG_ENTRIES = toTrackedChangelogEntries(CHANGELOG_ENTRIES);

/** All tracked entries, without the cutoff and the permissions of the viewer */
export const listTrackedChangelogEntries = () => TRACKED_CHANGELOG_ENTRIES;
