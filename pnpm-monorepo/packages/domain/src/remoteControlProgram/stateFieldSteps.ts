import { GRPC_STATE_STALE_AFTER_MILLISECONDS } from "./catalog.js";
import type { StateFieldScalar } from "./stateFields.js";

/** One stored row of the history of a field */
export interface StateFieldHistoryRow {
  readonly observedAt: Date;
  /** Null: the game gives no value any more */
  readonly value: StateFieldScalar | null;
  /** The value at the start of a period, not a change in the period */
  readonly isPeriodStart: boolean;
}

/** A time in which the relay observed the game of the owner */
export interface ObservedTimeRange {
  readonly startedAt: Date;
  readonly endedAt: Date;
}

/** The value of a field from this time to the next step */
export interface StateFieldStep {
  readonly time: Date;
  /** Null: no data, because the game gave no value or did not run */
  readonly value: StateFieldScalar | null;
}

/**
 * A shorter time without an observation is no gap in the data, for example a
 * restart of the relay service
 */
const MAXIMUM_PAUSE_MILLISECONDS = GRPC_STATE_STALE_AFTER_MILLISECONDS;

/**
 * Without the rows at the start of a period that repeat the value before the
 * period. The other rows stay, also with the same value: a second event can
 * have the same type.
 */
export const dropRepeatedPeriodStarts = <
  Row extends Pick<StateFieldHistoryRow, "value" | "isPeriodStart">,
>(
  rows: readonly Row[],
): Row[] =>
  rows.filter(
    ({ value, isPeriodStart }, index) =>
      !isPeriodStart || index === 0 || value !== rows[index - 1]?.value,
  );

/**
 * The ends of the observation: the times after which no period follows within
 * the pause
 */
const getObservationEnds = (
  periods: readonly ObservedTimeRange[],
  now: Date,
) => {
  const ends: Date[] = [];
  let lastEnd: Date | null = null;
  for (const { startedAt, endedAt } of periods) {
    if (
      lastEnd !== null &&
      startedAt.getTime() - lastEnd.getTime() > MAXIMUM_PAUSE_MILLISECONDS
    )
      ends.push(lastEnd);
    if (lastEnd === null || endedAt > lastEnd) lastEnd = endedAt;
  }
  if (
    lastEnd !== null &&
    now.getTime() - lastEnd.getTime() > MAXIMUM_PAUSE_MILLISECONDS
  )
    ends.push(lastEnd);

  return ends;
};

/**
 * The steps of a field in the time of the periods. A row at the start of a
 * period is missing when the field had no value at this time, thus the start
 * of such a period is a step without a value.
 *
 * @param periods In the order of their starts
 * @param rows In the order of their times
 */
export const createStateFieldSteps = (
  periods: readonly ObservedTimeRange[],
  rows: readonly StateFieldHistoryRow[],
  now: Date,
): StateFieldStep[] => {
  const startTimes = new Set(
    rows.flatMap(({ isPeriodStart, observedAt }) =>
      isPeriodStart ? [observedAt.getTime()] : [],
    ),
  );
  const startsWithoutValue = periods.filter(
    ({ startedAt }) => !startTimes.has(startedAt.getTime()),
  );
  const toStepWithoutValue = (observedAt: Date): StateFieldHistoryRow => ({
    observedAt,
    value: null,
    isPeriodStart: true,
  });

  // The sort keeps the order of the same times: the start, the rows, the end
  const sortedRows = [
    ...startsWithoutValue.map(({ startedAt }) => toStepWithoutValue(startedAt)),
    ...rows,
    ...getObservationEnds(periods, now).map(toStepWithoutValue),
  ].toSorted(
    (first, second) => first.observedAt.getTime() - second.observedAt.getTime(),
  );
  const firstValueIndex = sortedRows.findIndex(({ value }) => value !== null);
  if (firstValueIndex === -1) return [];

  return dropRepeatedPeriodStarts(sortedRows.slice(firstValueIndex)).map(
    ({ observedAt, value }) => ({ time: observedAt, value }),
  );
};
