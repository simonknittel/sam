import type { WalletBalancePoint } from "@sam-monorepo/domain";

/** A point of the graph, with the time in milliseconds */
export interface BalanceChartPoint {
  readonly time: number;
  readonly balance: number;
}

/**
 * The points of the step line. The read gives only the changes, thus the
 * last balance stays until `extendUntil`: the line ends there and not at the
 * last change.
 */
export const toBalanceChartPoints = (
  points: readonly WalletBalancePoint[],
  extendUntil: number,
): BalanceChartPoint[] => {
  const chartPoints = points.map(({ time, balance }) => ({
    time: time.getTime(),
    balance,
  }));

  const lastPoint = chartPoints.at(-1);
  if (lastPoint && extendUntil > lastPoint.time)
    chartPoints.push({ time: extendUntil, balance: lastPoint.balance });

  return chartPoints;
};
