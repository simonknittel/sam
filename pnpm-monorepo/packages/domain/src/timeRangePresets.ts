/**
 * The time range presets of the apps. Each app offers a part of them. The
 * values are in the URLs of the aUEC Wallet, thus they must not change.
 */
export enum TimeRangePreset {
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
  /** All data */
  All = "all",
}

type TimeRangePresetOfDays =
  | TimeRangePreset.Last7Days
  | TimeRangePreset.Last30Days
  | TimeRangePreset.Last90Days;

/** The calendar days of the presets of days, today included */
export const TIME_RANGE_PRESET_DAY_COUNTS: Readonly<
  Record<TimeRangePresetOfDays, number>
> = {
  [TimeRangePreset.Last7Days]: 7,
  [TimeRangePreset.Last30Days]: 30,
  [TimeRangePreset.Last90Days]: 90,
};

/** The presets that `getTimeRangePresetDays()` can give as calendar days */
export const CALENDAR_DAY_TIME_RANGE_PRESETS = [
  TimeRangePreset.Last7Days,
  TimeRangePreset.Last30Days,
  TimeRangePreset.Last90Days,
  TimeRangePreset.ThisMonth,
  TimeRangePreset.PreviousMonth,
  TimeRangePreset.ThisYear,
  TimeRangePreset.PreviousYear,
] as const satisfies readonly TimeRangePreset[];

export type CalendarDayTimeRangePreset =
  (typeof CALENDAR_DAY_TIME_RANGE_PRESETS)[number];

/**
 * `YYYY-MM-DD`. A day outside the month rolls over, thus day 0 is the last
 * day of the month before.
 */
const toDayKey = (year: number, monthIndex: number, day: number) =>
  new Date(Date.UTC(year, monthIndex, day)).toISOString().slice(0, 10);

/**
 * The calendar days of a preset, both inclusive. The calculation uses the
 * date parts, because the days around a daylight saving change are 23 and
 * 25 hours long.
 *
 * @param today `YYYY-MM-DD`
 */
export const getTimeRangePresetDays = (
  preset: CalendarDayTimeRangePreset,
  today: string,
): { readonly from: string; readonly to: string } => {
  const todayAtMidnight = new Date(`${today}T00:00:00.000Z`);
  const year = todayAtMidnight.getUTCFullYear();
  const monthIndex = todayAtMidnight.getUTCMonth();
  const day = todayAtMidnight.getUTCDate();

  switch (preset) {
    case TimeRangePreset.Last7Days:
    case TimeRangePreset.Last30Days:
    case TimeRangePreset.Last90Days:
      return {
        from: toDayKey(
          year,
          monthIndex,
          day - TIME_RANGE_PRESET_DAY_COUNTS[preset] + 1,
        ),
        to: today,
      };

    case TimeRangePreset.ThisMonth:
      return { from: toDayKey(year, monthIndex, 1), to: today };

    case TimeRangePreset.PreviousMonth:
      return {
        from: toDayKey(year, monthIndex - 1, 1),
        to: toDayKey(year, monthIndex, 0),
      };

    case TimeRangePreset.ThisYear:
      return { from: toDayKey(year, 0, 1), to: today };

    case TimeRangePreset.PreviousYear:
      return { from: toDayKey(year - 1, 0, 1), to: toDayKey(year, 0, 0) };

    default:
      throw new Error(`Unknown time range preset: ${preset satisfies never}`);
  }
};
