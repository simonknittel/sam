import {
  AUEC_LOG_ENTRY_TYPES,
  gameEnvironmentSchema,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { idSchema } from "../pagination.js";
import {
  feedEntryPositionSchema,
  FeedEntryReadMode,
  readFeedEntries,
  type FeedLogEntry,
} from "../remoteControlProgram/index.js";

export const readAuecWalletLogEntriesInputSchema = z.object({
  owner_citizen_id: idSchema,
  /** Null: the entries without a game environment */
  game_environment: gameEnvironmentSchema.nullable(),
  /** The time of the observation. Without it: no limit. */
  start: z.date().optional(),
  /** Exclusive */
  end: z.date(),
  /**
   * The `nextPageCursor` of the previous page. Absent for the first page.
   * `useInfiniteQuery()` of tRPC sets the field with this name.
   */
  cursor: feedEntryPositionSchema.optional(),
});

export type ReadAuecWalletLogEntriesInput = z.output<
  typeof readAuecWalletLogEntriesInputSchema
>;

export interface AuecWalletLogEntries {
  /** Newest first, at most `MAXIMUM_FEED_ENTRIES_PER_READ` entries */
  readonly entries: FeedLogEntry[];
  /** Null after the last page */
  readonly nextPageCursor: string | null;
}

/**
 * The log entries of the aUEC types (`AUEC_LOG_ENTRY_TYPES`) of one owner in
 * one game environment and a time range, newest first, one page after the
 * other. The grants on `log_entries` decide which entries the viewer reads
 * (see `readFeedEntries()`): the aUEC Wallet needs no `logAnalyzer;read`.
 *
 * @throws ForbiddenError the errors of `readFeedEntries()`
 */
export const readAuecWalletLogEntries = async (
  context: ApplicationContext,
  actor: Actor,
  input: ReadAuecWalletLogEntriesInput,
): Promise<AuecWalletLogEntries> => {
  const { entries, nextPageCursor } = await readFeedEntries(context, actor, {
    mode: FeedEntryReadMode.Snapshot,
    owner_citizen_ids: [input.owner_citizen_id],
    types: [...AUEC_LOG_ENTRY_TYPES],
    game_environment: input.game_environment,
    start: input.start,
    end: input.end,
    page_cursor: input.cursor,
  });

  return { entries, nextPageCursor };
};
