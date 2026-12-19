import {
  CapabilityId,
  computeWalletSums,
  dropRepeatedPeriodStarts,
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
  readStateFieldHistory,
  StateFieldHistorySelection,
} from "../remoteControlProgram/index.js";
import { withSpan } from "../withSpan.js";

/**
 * The changes of the balance that one read gives for each range. A session of
 * 4 hours gives approximately 20 to 50 changes, thus a year with a session
 * each day gives approximately 7,000 to 18,000 changes.
 */
const MAXIMUM_WALLET_BALANCE_CHANGES_PER_RANGE = 50_000;

export const readAuecWalletBalanceInputSchema = z.object({
  owner_citizen_id: idSchema,
  /** Null: the history without a game environment */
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
   * the safe integers of a number as a balance (`walletBalanceValueSchema`).
   */
  readonly points: WalletBalancePoint[];
  /** The sums of the changes in the range. Null without a balance in the range. */
  readonly sums: WalletSums | null;
  /**
   * The sums of the changes in the comparison range. Null without a
   * comparison range or without a balance in it.
   */
  readonly comparisonSums: WalletSums | null;
  /**
   * True when the range has more changes than
   * `MAXIMUM_WALLET_BALANCE_CHANGES_PER_RANGE`. Then the points and the sums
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

/** The path of the field of `wallet_balance` */
export const WALLET_BALANCE_FIELD_PATH = "balance";

/** The changes of the balance in the range, oldest first, up to the maximum */
const readBalanceChanges = async (
  context: ApplicationContext,
  actor: Actor,
  input: ReadAuecWalletBalanceInput,
  range: BalanceRange,
  maximumRows: number,
) => {
  const { rows, isIncomplete } = await readStateFieldHistory(
    context,
    actor,
    {
      owner_citizen_id: input.owner_citizen_id,
      capability_id: CapabilityId.WalletBalance,
      field_path: WALLET_BALANCE_FIELD_PATH,
      game_environment: input.game_environment,
    },
    range,
    { kind: StateFieldHistorySelection.Oldest, maximumRows },
  );
  // The balance is unknown, for example in the main menu
  const balances = rows.flatMap(({ observedAt, value, isPeriodStart }) =>
    typeof value === "number" ? [{ observedAt, value, isPeriodStart }] : [],
  );

  return { changes: dropRepeatedPeriodStarts(balances), isIncomplete };
};

const computeSums = (changes: readonly { readonly value: number }[]) =>
  computeWalletSums(changes.map(({ value }) => ({ balance: BigInt(value) })));

/**
 * The wallet balance of one owner in one game environment: the points of the
 * graph and the sums of the range, and the sums of the comparison range. The
 * read gives only the balances that the grants give to the viewer. Each range
 * counts only its own changes: the first balance of a range is its baseline
 * (`computeWalletSums()`).
 *
 * @param maximumChangesPerRange The tests lower it
 * @throws ForbiddenError the errors of `readStateFieldHistory()`
 */
export const readAuecWalletBalance = (
  context: ApplicationContext,
  actor: Actor,
  input: ReadAuecWalletBalanceInput,
  maximumChangesPerRange = MAXIMUM_WALLET_BALANCE_CHANGES_PER_RANGE,
): Promise<AuecWalletBalance> =>
  withSpan(context, "readAuecWalletBalance", async (span) => {
    const [range, comparison] = await Promise.all([
      readBalanceChanges(context, actor, input, input, maximumChangesPerRange),
      input.comparison
        ? readBalanceChanges(
            context,
            actor,
            input,
            input.comparison,
            maximumChangesPerRange,
          )
        : null,
    ]);
    const isComparisonIncomplete = comparison?.isIncomplete ?? false;
    span.setAttributes({
      "auec_wallet.change_count": range.changes.length,
      "auec_wallet.comparison_change_count": comparison?.changes.length ?? 0,
      "auec_wallet.is_incomplete": range.isIncomplete,
      "auec_wallet.is_comparison_incomplete": isComparisonIncomplete,
    });

    return {
      points: reduceWalletBalancePoints(
        range.changes.map(({ observedAt, value }) => ({
          time: observedAt,
          balance: value,
        })),
      ),
      sums: computeSums(range.changes),
      comparisonSums: comparison && computeSums(comparison.changes),
      isIncomplete: range.isIncomplete,
      isComparisonIncomplete,
    };
  });
