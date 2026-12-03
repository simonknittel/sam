import {
  getVisibleTimeRanges,
  type EffectiveReadAccess,
  type VisibleTimeRange,
} from "@sam-monorepo/domain";

/** The time window of a read. The end is exclusive. Without a side: no limit. */
export interface TimeWindow {
  readonly start?: Date | undefined;
  readonly end?: Date | undefined;
}

/**
 * The times of a filter, also a Prisma `DateTimeFilter`. The start belongs to
 * the range, the end does not. Without a side: no limit.
 */
export interface VisibleTime {
  readonly gte: Date | undefined;
  readonly lt: Date | undefined;
}

/** The owners whose data of this time the viewer can read */
export interface VisibleTimeFilter {
  readonly ownerCitizenIds: string[];
  readonly time: VisibleTime;
}

/** Null is no limit */
const getLaterStart = (first: Date | null, second: Date | null) => {
  if (first === null) return second;
  if (second === null) return first;
  return first > second ? first : second;
};

/** Null is no limit */
const getEarlierEnd = (first: Date | null, second: Date | null) => {
  if (first === null) return second;
  if (second === null) return first;
  return first < second ? first : second;
};

/** Null when the range has no time in the window */
const createTimeFilter = (
  range: VisibleTimeRange,
  window: TimeWindow,
): VisibleTime | null => {
  const start = getLaterStart(range.start, window.start ?? null);
  const end = getEarlierEnd(range.end, window.end ?? null);
  if (start !== null && end !== null && start >= end) return null;

  return { gte: start ?? undefined, lt: end ?? undefined };
};

/**
 * The filters of the data that a read at the time gives: one filter for each
 * visible time range in the window, with all owners of this range (decision
 * 30). The history grants of many owners give the same range, thus one
 * filter covers them. Empty when the viewer can read no data in the window.
 */
export const createVisibleTimeFilters = (
  accessByOwnerCitizenId: ReadonlyMap<string, EffectiveReadAccess>,
  window: TimeWindow,
  now: Date,
): VisibleTimeFilter[] => {
  const filtersByRange = new Map<string, VisibleTimeFilter>();

  for (const [ownerCitizenId, access] of accessByOwnerCitizenId) {
    if (!access.isGranted) continue;

    for (const range of getVisibleTimeRanges(access, now)) {
      const time = createTimeFilter(range, window);
      if (!time) continue;

      const rangeKey = JSON.stringify([time.gte, time.lt]);
      const filter = filtersByRange.get(rangeKey);
      if (filter) filter.ownerCitizenIds.push(ownerCitizenId);
      else
        filtersByRange.set(rangeKey, {
          ownerCitizenIds: [ownerCitizenId],
          time,
        });
    }
  }

  return Array.from(filtersByRange.values());
};
