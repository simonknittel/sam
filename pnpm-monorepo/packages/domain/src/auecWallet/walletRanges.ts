import {
  getLocalDate,
  getStartOfLocalDay,
  ORGANIZATION_TIMEZONE,
  subtractCalendarDays,
} from "../timeZone.js";

/**
 * The time range presets of the aUEC Wallet. The calendar presets use the
 * days, months and years of `ORGANIZATION_TIMEZONE`.
 */
export enum AuecWalletRangePreset {
  Last24Hours = "24h",
  Last7Days = "7d",
  Last30Days = "30d",
  Last90Days = "90d",
  /** The year up to now: from the same time one year before */
  LastYear = "1y",
  /** From the start of the current month */
  ThisMonth = "this_month",
  /** The full month before the current month */
  PreviousMonth = "previous_month",
  /** From the start of the current year */
  ThisYear = "this_year",
  /** The full year before the current year */
  PreviousYear = "previous_year",
  /** From the latest release of a LIVE patch */
  CurrentPatch = "current_patch",
  /** All data, without a comparison */
  All = "all",
}

export const DEFAULT_AUEC_WALLET_RANGE_PRESET =
  AuecWalletRangePreset.Last30Days;

/** The start belongs to the range, the end does not */
export interface AuecWalletTimeRange {
  readonly start: Date;
  readonly end: Date;
}

export interface AuecWalletRange {
  /** Undefined: no limit */
  readonly start?: Date;
  /** Exclusive */
  readonly end: Date;
  /** Null: the range has no comparison range */
  readonly comparison: AuecWalletTimeRange | null;
}

/** The release of a LIVE patch */
interface PatchRelease {
  readonly releasedAt: Date;
}

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

const getEarlierDate = (first: Date, second: Date) =>
  first < second ? first : second;

/**
 * The same wall time the given number of calendar months before. A day that
 * the earlier month does not have rolls over into the next month, for
 * example March 31 gives March 3 (or March 2 in a leap year) one month
 * before.
 */
const subtractCalendarMonths = (instant: Date, months: number) => {
  const { year, month, day } = getLocalDate(instant, ORGANIZATION_TIMEZONE);
  const days =
    (Date.UTC(year, month - 1, day) - Date.UTC(year, month - 1 - months, day)) /
    DAY_MILLISECONDS;

  return subtractCalendarDays(instant, days, ORGANIZATION_TIMEZONE);
};

/** A month outside the year rolls over, like in `getStartOfLocalDay()` */
const getStartOfLocalMonth = (year: number, month: number) =>
  getStartOfLocalDay({ year, month, day: 1 }, ORGANIZATION_TIMEZONE);

/**
 * A range from the start to the end, and its comparison range: the range of
 * the same length in milliseconds directly before. The custom ranges, the
 * zoomed ranges and "24 Stunden" use it.
 */
export const getAuecWalletCustomRange = ({
  start,
  end,
}: AuecWalletTimeRange): AuecWalletRange => ({
  start,
  end,
  comparison: {
    start: new Date(start.getTime() - (end.getTime() - start.getTime())),
    end: start,
  },
});

/**
 * The period up to `now`, and its comparison range: the same period directly
 * before. The period is calendar days or months, thus across a change of the
 * daylight saving time, each range starts at the same wall time as `now`.
 */
const getRollingRange = (
  now: Date,
  subtractPeriod: (instant: Date) => Date,
): AuecWalletRange => {
  const start = subtractPeriod(now);

  return {
    start,
    end: now,
    comparison: { start: subtractPeriod(start), end: start },
  };
};

/**
 * The part of a month or a year up to now, and its comparison range: the
 * same part of the month or the year before. When the period before is
 * shorter, the comparison range is the full period before.
 */
const getElapsedPeriodRange = (
  start: Date,
  previousStart: Date,
  now: Date,
  periodMonths: number,
): AuecWalletRange => ({
  start,
  end: now,
  comparison: {
    start: previousStart,
    end: getEarlierDate(subtractCalendarMonths(now, periodMonths), start),
  },
});

/**
 * The range of the preset "Aktueller Patch": from the latest release up to
 * now, and its comparison range: from the release before it to the latest
 * release. Null without a release up to now.
 *
 * @param patches The releases of the LIVE patches, in any order
 */
export const getAuecWalletCurrentPatchRange = (
  patches: readonly PatchRelease[],
  now: Date,
): AuecWalletRange | null => {
  const [latestRelease, previousRelease] = patches
    .map(({ releasedAt }) => releasedAt)
    .filter((releasedAt) => releasedAt <= now)
    .sort((first, second) => second.getTime() - first.getTime());
  if (!latestRelease) return null;

  return {
    start: latestRelease,
    end: now,
    comparison: previousRelease
      ? { start: previousRelease, end: latestRelease }
      : null,
  };
};

/** The calendar days of the rolling presets of days */
const ROLLING_PRESET_DAYS: Readonly<
  Record<
    | AuecWalletRangePreset.Last7Days
    | AuecWalletRangePreset.Last30Days
    | AuecWalletRangePreset.Last90Days,
    number
  >
> = {
  [AuecWalletRangePreset.Last7Days]: 7,
  [AuecWalletRangePreset.Last30Days]: 30,
  [AuecWalletRangePreset.Last90Days]: 90,
};

/**
 * The range of a preset at the time `now`, with its comparison range:
 * - "24 Stunden" compares with the 24 hours directly before.
 * - The other rolling presets compare with the same number of calendar days
 *   or months directly before.
 * - "This month" and "this year" compare with the same part of the period
 *   before, and "previous month" and "previous year" with the full period
 *   before.
 *
 * `getAuecWalletCurrentPatchRange()` gives the range of "Aktueller Patch".
 */
export const getAuecWalletPresetRange = (
  preset: Exclude<AuecWalletRangePreset, AuecWalletRangePreset.CurrentPatch>,
  now: Date,
): AuecWalletRange => {
  const { year, month } = getLocalDate(now, ORGANIZATION_TIMEZONE);

  switch (preset) {
    case AuecWalletRangePreset.Last24Hours:
      return getAuecWalletCustomRange({
        start: new Date(now.getTime() - DAY_MILLISECONDS),
        end: now,
      });

    case AuecWalletRangePreset.Last7Days:
    case AuecWalletRangePreset.Last30Days:
    case AuecWalletRangePreset.Last90Days:
      return getRollingRange(now, (instant) =>
        subtractCalendarDays(
          instant,
          ROLLING_PRESET_DAYS[preset],
          ORGANIZATION_TIMEZONE,
        ),
      );

    case AuecWalletRangePreset.LastYear:
      return getRollingRange(now, (instant) =>
        subtractCalendarMonths(instant, 12),
      );

    case AuecWalletRangePreset.ThisMonth:
      return getElapsedPeriodRange(
        getStartOfLocalMonth(year, month),
        getStartOfLocalMonth(year, month - 1),
        now,
        1,
      );

    case AuecWalletRangePreset.PreviousMonth:
      return {
        start: getStartOfLocalMonth(year, month - 1),
        end: getStartOfLocalMonth(year, month),
        comparison: {
          start: getStartOfLocalMonth(year, month - 2),
          end: getStartOfLocalMonth(year, month - 1),
        },
      };

    case AuecWalletRangePreset.ThisYear:
      return getElapsedPeriodRange(
        getStartOfLocalMonth(year, 1),
        getStartOfLocalMonth(year - 1, 1),
        now,
        12,
      );

    case AuecWalletRangePreset.PreviousYear:
      return {
        start: getStartOfLocalMonth(year - 1, 1),
        end: getStartOfLocalMonth(year, 1),
        comparison: {
          start: getStartOfLocalMonth(year - 2, 1),
          end: getStartOfLocalMonth(year - 1, 1),
        },
      };

    case AuecWalletRangePreset.All:
      return { end: now, comparison: null };

    default:
      throw new Error(
        `Unknown range preset of the aUEC Wallet: ${preset satisfies never}`,
      );
  }
};
