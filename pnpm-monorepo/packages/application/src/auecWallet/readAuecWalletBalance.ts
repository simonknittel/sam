import {
  CapabilityId,
  computeWalletSums,
  gameEnvironmentSchema,
  reduceWalletBalancePoints,
  type WalletBalancePoint,
  type WalletSums,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { idSchema } from "../pagination.js";
import {
  feedEntryPositionSchema,
  readStateHistory,
} from "../remoteControlProgram/index.js";
import { withSpan } from "../withSpan.js";

/**
 * The pages of changes that one read gives for each range, with
 * `MAXIMUM_STATE_HISTORY_ROWS_PER_READ` rows each. A session of 4 hours gives
 * approximately 20 to 50 changes, thus a year with a session each day gives
 * approximately 7 to 18 pages. A page over a long range takes up to
 * approximately 300 ms, thus the limit also bounds the time of a read.
 */
const MAXIMUM_WALLET_BALANCE_PAGES_PER_RANGE = 50;

export const readAuecWalletBalanceInputSchema = z.object({
  owner_citizen_id: idSchema,
  /** Null: the rows without a game environment */
  game_environment: gameEnvironmentSchema.nullable(),
  /** The time of the observation. Without it: no limit. */
  start: z.date().optional(),
  /** Exclusive */
  end: z.date(),
  /** The comparison range. The end is exclusive. Null: no comparison. */
  comparison: z.object({ start: z.date(), end: z.date() }).nullable(),
});

export type ReadAuecWalletBalanceInput = z.output<
  typeof readAuecWalletBalanceInputSchema
>;

export interface AuecWalletBalance {
  /**
   * The balance at each change in the range, oldest first, reduced for the
   * graph (`reduceWalletBalancePoints()`). A number: the relay accepts only
   * the safe integers of a number as a balance (`walletBalanceValueSchema`),
   * thus the conversion of the stored `BigInt` is exact.
   */
  readonly points: WalletBalancePoint[];
  /** The sums of the changes in the range. Null without a row in the range. */
  readonly sums: WalletSums | null;
  /**
   * The sums of the changes in the comparison range. Null without a
   * comparison range or without a row in it.
   */
  readonly comparisonSums: WalletSums | null;
  /**
   * True when the range has more pages than
   * `MAXIMUM_WALLET_BALANCE_PAGES_PER_RANGE`. Then the points and the sums
   * contain only the older part of the range.
   */
  readonly isIncomplete: boolean;
  /** The same for the comparison range and its sums */
  readonly isComparisonIncomplete: boolean;
}

interface BalanceRange {
  readonly start?: Date | undefined;
  readonly end: Date;
}

interface BalanceRow {
  readonly observedAt: Date;
  readonly balance: bigint;
}

/**
 * The changes of the balance in the range, oldest first, one page after the
 * other, up to the maximum of pages
 */
const readBalanceChanges = async (
  context: ApplicationContext,
  actor: Actor,
  input: ReadAuecWalletBalanceInput,
  { start, end }: BalanceRange,
  maximumPages: number,
) => {
  const rows: BalanceRow[] = [];
  let pageCursor: string | null = null;
  for (let pageCount = 0; pageCount < maximumPages; pageCount++) {
    const page = await readStateHistory(context, actor, {
      capability_id: CapabilityId.WalletBalance,
      owner_citizen_ids: [input.owner_citizen_id],
      game_environment: input.game_environment,
      changes_only: true,
      start,
      end,
      page_cursor:
        pageCursor === null
          ? undefined
          : feedEntryPositionSchema.parse(pageCursor),
    });
    if (page.capabilityId !== CapabilityId.WalletBalance)
      throw new Error(`Unexpected state capability: ${page.capabilityId}`);

    rows.push(...page.rows);
    if (page.nextPageCursor === null) return { rows, isComplete: true };
    pageCursor = page.nextPageCursor;
  }

  return { rows, isComplete: false };
};

/**
 * The wallet balance of one owner in one game environment: the points of the
 * graph and the sums of the range, and the sums of the comparison range. The
 * read gives only the rows that change the balance (`changes_only` of
 * `readStateHistory()`), and only the rows that the grants give to the
 * viewer. Each range counts only the changes between its own rows: the first
 * row of a range is its baseline (`computeWalletSums()`).
 *
 * @param maximumPagesPerRange The tests lower it
 * @throws ForbiddenError the errors of `readStateHistory()`
 */
export const readAuecWalletBalance = (
  context: ApplicationContext,
  actor: Actor,
  input: ReadAuecWalletBalanceInput,
  maximumPagesPerRange = MAXIMUM_WALLET_BALANCE_PAGES_PER_RANGE,
): Promise<AuecWalletBalance> =>
  withSpan(context, "readAuecWalletBalance", async (span) => {
    const [range, comparison] = await Promise.all([
      readBalanceChanges(context, actor, input, input, maximumPagesPerRange),
      input.comparison
        ? readBalanceChanges(
            context,
            actor,
            input,
            input.comparison,
            maximumPagesPerRange,
          )
        : null,
    ]);
    const isIncomplete = !range.isComplete;
    const isComparisonIncomplete =
      comparison !== null && !comparison.isComplete;
    span.setAttribute("auec_wallet.row_count", range.rows.length);
    span.setAttribute(
      "auec_wallet.comparison_row_count",
      comparison?.rows.length ?? 0,
    );
    span.setAttribute("auec_wallet.is_incomplete", isIncomplete);
    span.setAttribute(
      "auec_wallet.is_comparison_incomplete",
      isComparisonIncomplete,
    );

    return {
      points: reduceWalletBalancePoints(
        range.rows.map(({ observedAt, balance }) => ({
          time: observedAt,
          balance: Number(balance),
        })),
      ),
      sums: computeWalletSums(range.rows),
      comparisonSums: comparison && computeWalletSums(comparison.rows),
      isIncomplete,
      isComparisonIncomplete,
    };
  });
