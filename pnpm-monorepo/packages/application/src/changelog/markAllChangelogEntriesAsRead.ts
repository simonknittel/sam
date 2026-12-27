import { ReadMarkerSubject } from "@sam-monorepo/domain";
import { requireCitizen, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { markAnnouncementsAsRead } from "../readMarkers/announcements.js";
import { markReadableItemsAsRead } from "../readMarkers/writeReadMarkers.js";
import { withSpan } from "../withSpan.js";
import { findAllNewChangelogEntryKeys } from "./changelogReadMarkers.js";

export interface MarkAllChangelogEntriesAsReadOutput {
  /** The number of the entries which were new for the actor before this call */
  readonly new_count: number;
}

/** Also marks the notifications which announced the entries as read */
export const markAllChangelogEntriesAsRead = (
  context: ApplicationContext,
  actor: Actor,
): Promise<MarkAllChangelogEntriesAsReadOutput> =>
  withSpan(context, "markAllChangelogEntriesAsRead", async () => {
    requireCitizen(actor);

    const newKeys = await findAllNewChangelogEntryKeys(context, actor);
    const { readableItems, newItems } = await markReadableItemsAsRead(
      context,
      actor,
      newKeys.map((subjectId) => ({
        subject: ReadMarkerSubject.ChangelogEntry,
        subjectId,
      })),
    );
    await markAnnouncementsAsRead(context, actor, readableItems);

    return { new_count: newItems.length };
  });
