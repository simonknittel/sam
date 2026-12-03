/** The sums of the changes of the wallet balance in one time range, in aUEC */
export interface WalletSums {
  /** The sum of the increases */
  readonly revenue: bigint;
  /** The sum of the decreases, as a positive value */
  readonly expenses: bigint;
  /** The revenue minus the expenses */
  readonly profit: bigint;
  readonly lastBalance: bigint;
}

/**
 * The sums of the changes between the rows of the history of
 * `wallet_balance` of one owner and one game environment, sorted by the time
 * of the observation. Each change counts, also a wipe. The first row is the
 * baseline: a change from a row before the rows counts in no range, thus a
 * range and its comparison range each count only their own changes. Null
 * without a row.
 */
export const computeWalletSums = (
  rows: readonly { readonly balance: bigint }[],
): WalletSums | null => {
  const [firstRow, ...otherRows] = rows;
  if (!firstRow) return null;

  let revenue = 0n;
  let expenses = 0n;
  let previousBalance = firstRow.balance;
  for (const { balance } of otherRows) {
    const change = balance - previousBalance;
    if (change > 0n) revenue += change;
    else expenses -= change;
    previousBalance = balance;
  }

  return {
    revenue,
    expenses,
    profit: revenue - expenses,
    lastBalance: previousBalance,
  };
};

/**
 * The change of a value against the value of the comparison range, as a
 * fraction of the absolute previous value: 0.25 is an increase of 25 %, and
 * -1.5 a decrease of 150 %. Null without a previous value and for a previous
 * value of 0, because the change has no reference then.
 */
export const computeRelativeChange = (
  current: bigint,
  previous: bigint | null,
): number | null => {
  if (previous === null || previous === 0n) return null;

  const absolutePrevious = previous < 0n ? -previous : previous;

  return Number(current - previous) / Number(absolutePrevious);
};
