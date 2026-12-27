import { NotificationKind } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import { ConflictError } from "../errors.js";
import { triggerNotificationsAfterSave } from "../notifications.js";
import type { LiveChangelogEntry } from "../ports/changelog.js";
import { withSpan } from "../withSpan.js";
import { ChangelogErrorMessage } from "./changelogErrors.js";

/**
 * The entries before this date were live before the start of the
 * notifications, thus they never notify
 */
const ANNOUNCED_SINCE = "2026-12-28";

export interface AnnounceChangelogEntriesOutput {
  readonly announcedEntryCount: number;
  /** The next run tries them again */
  readonly failedEntryCount: number;
}

/**
 * The rows come before the triggers: the unique key gives each entry to only
 * one run
 */
const claimNewEntries = async (
  context: ApplicationContext,
  trackedEntries: readonly LiveChangelogEntry[],
): Promise<LiveChangelogEntry[]> => {
  const entries = trackedEntries.filter(
    (entry) => entry.date >= ANNOUNCED_SINCE,
  );
  if (entries.length === 0) return [];

  const rows = await context.prisma.announcedChangelogEntry.createManyAndReturn(
    {
      data: entries.map((entry) => ({ changelogEntryKey: entry.key })),
      skipDuplicates: true,
      select: { changelogEntryKey: true },
    },
  );
  const claimedKeys = new Set(rows.map((row) => row.changelogEntryKey));

  return entries.filter((entry) => claimedKeys.has(entry.key));
};

/**
 * A failed trigger deletes the row, thus the next run tries again
 *
 * @returns whether the trigger did not fail
 */
const announceEntry = async (
  context: ApplicationContext,
  entry: LiveChangelogEntry,
): Promise<boolean> => {
  const isTriggered = await triggerNotificationsAfterSave(context, [
    {
      type: NotificationKind.ChangelogEntryPublished,
      payload: {
        changelogEntryKey: entry.key,
        title: entry.title,
        kind: entry.kind,
        date: entry.date,
        requiredPermissionString: entry.requiredPermissionString,
      },
    },
  ]);
  if (isTriggered) return true;

  await context.prisma.announcedChangelogEntry.deleteMany({
    where: { changelogEntryKey: entry.key },
  });
  return false;
};

/**
 * Announces each tracked entry of the live app one time. A rollback keeps the
 * rows, thus the next release does not announce its entries again.
 *
 * @throws when the live app does not give its entries. The run then announces
 * nothing.
 */
export const announceChangelogEntries = (
  context: ApplicationContext,
): Promise<AnnounceChangelogEntriesOutput> =>
  withSpan(context, "announceChangelogEntries", async () => {
    if (!context.liveChangelog)
      throw new ConflictError(ChangelogErrorMessage.NotAvailable);

    const entries = await claimNewEntries(
      context,
      await context.liveChangelog.listTrackedEntries(),
    );
    const results = await Promise.all(
      entries.map((entry) => announceEntry(context, entry)),
    );

    return {
      announcedEntryCount: results.filter(Boolean).length,
      failedEntryCount: results.filter((isAnnounced) => !isAnnounced).length,
    };
  });
