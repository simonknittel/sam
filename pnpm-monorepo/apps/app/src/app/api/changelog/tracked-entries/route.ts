import { listTrackedChangelogEntries } from "@/modules/changelog/utils/listTrackedChangelogEntries";
import { createTrackedChangelogEntriesAnswer } from "@sam-monorepo/infrastructure";

/**
 * The automations read the list and announce the new entries, see
 * `docs/architecture/notifications.md`. Public and static: the repository
 * publishes the same data.
 */
export const dynamic = "force-static";

export const GET = () =>
  Response.json(
    createTrackedChangelogEntriesAnswer(listTrackedChangelogEntries()),
  );
