import type { StateFieldStep } from "@sam-monorepo/domain";

/** A point of the graph, with the time in milliseconds */
export interface FieldHistoryPoint {
  readonly time: number;
  /** Null: the line has a gap */
  readonly value: number | null;
}

/**
 * The points of a step line. A value stays until the next step, thus the line
 * gets a point at the end of each value before a gap, and at the end of the
 * range.
 */
export const toFieldHistoryPoints = (
  steps: readonly StateFieldStep[],
  end: Date,
): FieldHistoryPoint[] => {
  const points: FieldHistoryPoint[] = [];
  let lastValue: number | null = null;
  for (const { time, value } of steps) {
    const nextValue = typeof value === "number" ? value : null;
    if (nextValue === null && lastValue !== null)
      points.push({ time: time.getTime(), value: lastValue });
    points.push({ time: time.getTime(), value: nextValue });
    lastValue = nextValue;
  }
  if (lastValue !== null)
    points.push({ time: end.getTime(), value: lastValue });

  return points;
};
