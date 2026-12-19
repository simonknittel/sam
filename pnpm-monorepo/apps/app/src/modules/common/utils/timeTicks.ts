import {
  getLocalDate,
  getStartOfLocalDay,
  ORGANIZATION_TIMEZONE,
} from "@sam-monorepo/domain";

const MINUTE_MILLISECONDS = 60 * 1000;
const HOUR_MILLISECONDS = 60 * MINUTE_MILLISECONDS;
const DAY_MILLISECONDS = 24 * HOUR_MILLISECONDS;

enum TickUnit {
  Minute = "minute",
  Hour = "hour",
  Day = "day",
  Month = "month",
  Year = "year",
}

interface TickInterval {
  readonly unit: TickUnit;
  readonly count: number;
}

const APPROXIMATE_UNIT_MILLISECONDS: Readonly<Record<TickUnit, number>> = {
  [TickUnit.Minute]: MINUTE_MILLISECONDS,
  [TickUnit.Hour]: HOUR_MILLISECONDS,
  [TickUnit.Day]: DAY_MILLISECONDS,
  [TickUnit.Month]: 30 * DAY_MILLISECONDS,
  [TickUnit.Year]: 365 * DAY_MILLISECONDS,
};

/** From the shortest to the longest interval */
const TICK_INTERVALS: readonly TickInterval[] = [
  { unit: TickUnit.Minute, count: 15 },
  { unit: TickUnit.Minute, count: 30 },
  { unit: TickUnit.Hour, count: 1 },
  { unit: TickUnit.Hour, count: 3 },
  { unit: TickUnit.Hour, count: 6 },
  { unit: TickUnit.Hour, count: 12 },
  { unit: TickUnit.Day, count: 1 },
  { unit: TickUnit.Day, count: 2 },
  { unit: TickUnit.Day, count: 7 },
  { unit: TickUnit.Day, count: 14 },
  { unit: TickUnit.Month, count: 1 },
  { unit: TickUnit.Month, count: 3 },
  { unit: TickUnit.Month, count: 6 },
];

const getApproximateMilliseconds = ({ unit, count }: TickInterval) =>
  APPROXIMATE_UNIT_MILLISECONDS[unit] * count;

const selectInterval = (duration: number, maximumTickCount: number) =>
  TICK_INTERVALS.find(
    (interval) =>
      duration / getApproximateMilliseconds(interval) <= maximumTickCount,
  ) ?? {
    unit: TickUnit.Year,
    count: Math.max(
      1,
      Math.ceil(
        duration /
          APPROXIMATE_UNIT_MILLISECONDS[TickUnit.Year] /
          maximumTickCount,
      ),
    ),
  };

/** The number of the day since 1970-01-01. Day 4 is a Monday. */
const getEpochDay = (year: number, month: number, day: number) =>
  Math.round(Date.UTC(year, month - 1, day) / DAY_MILLISECONDS);

const EPOCH_DAY_OF_FIRST_MONDAY = 4;

/**
 * The candidate ticks of the interval, from the start of the local day, the
 * month or the year of `start` until after `end`. They are aligned in the
 * time zone of the organization: a week starts on a Monday, and three months
 * start in January, April, July and October.
 */
const getCandidateTicks = (
  start: number,
  end: number,
  { unit, count }: TickInterval,
) => {
  const { year, month, day } = getLocalDate(
    new Date(start),
    ORGANIZATION_TIMEZONE,
  );
  const startOfDay = (date: { year: number; month: number; day: number }) =>
    getStartOfLocalDay(date, ORGANIZATION_TIMEZONE).getTime();

  const ticks: number[] = [];
  switch (unit) {
    case TickUnit.Minute:
    case TickUnit.Hour: {
      // A day with a daylight saving change moves the later ticks of the day
      // by one hour. Each tick still shows its own time.
      const firstDayStart = startOfDay({ year, month, day });
      for (
        let tick = firstDayStart;
        tick <= end;
        tick += count * APPROXIMATE_UNIT_MILLISECONDS[unit]
      )
        ticks.push(tick);
      break;
    }

    case TickUnit.Day:
      for (
        let dayOffset = 0, tick = startOfDay({ year, month, day });
        tick <= end;
        dayOffset++, tick = startOfDay({ year, month, day: day + dayOffset })
      ) {
        const epochDay = getEpochDay(year, month, day + dayOffset);
        if ((epochDay - EPOCH_DAY_OF_FIRST_MONDAY) % count === 0)
          ticks.push(tick);
      }
      break;

    case TickUnit.Month:
      for (
        let monthOffset = 0, tick = startOfDay({ year, month, day: 1 });
        tick <= end;
        monthOffset++,
          tick = startOfDay({ year, month: month + monthOffset, day: 1 })
      )
        if ((month - 1 + monthOffset) % count === 0) ticks.push(tick);
      break;

    case TickUnit.Year:
      for (
        let yearOffset = 0, tick = startOfDay({ year, month: 1, day: 1 });
        tick <= end;
        yearOffset++,
          tick = startOfDay({ year: year + yearOffset, month: 1, day: 1 })
      )
        if ((year + yearOffset) % count === 0) ticks.push(tick);
      break;

    default:
      throw new Error(`Unknown tick unit: ${unit satisfies never}`);
  }

  return ticks;
};

const timeFormat = new Intl.DateTimeFormat("de-DE", {
  timeZone: ORGANIZATION_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
});

const dayFormat = new Intl.DateTimeFormat("de-DE", {
  timeZone: ORGANIZATION_TIMEZONE,
  day: "2-digit",
  month: "2-digit",
});

const monthFormat = new Intl.DateTimeFormat("de-DE", {
  timeZone: ORGANIZATION_TIMEZONE,
  month: "short",
  year: "2-digit",
});

const yearFormat = new Intl.DateTimeFormat("de-DE", {
  timeZone: ORGANIZATION_TIMEZONE,
  year: "numeric",
});

const isStartOfLocalDay = (tick: number) =>
  getStartOfLocalDay(
    getLocalDate(new Date(tick), ORGANIZATION_TIMEZONE),
    ORGANIZATION_TIMEZONE,
  ).getTime() === tick;

const formatTick = (tick: number, unit: TickUnit) => {
  switch (unit) {
    case TickUnit.Minute:
    case TickUnit.Hour:
      // The tick of a new day shows the day, for example "02.12."
      return isStartOfLocalDay(tick)
        ? dayFormat.format(tick)
        : timeFormat.format(tick);

    case TickUnit.Day:
      return dayFormat.format(tick);

    case TickUnit.Month:
      return monthFormat.format(tick);

    case TickUnit.Year:
      return yearFormat.format(tick);

    default:
      throw new Error(`Unknown tick unit: ${unit satisfies never}`);
  }
};

/**
 * The ticks of a time axis from `start` to `end` (milliseconds), at most
 * `maximumTickCount`, at round times of the time zone of the organization,
 * and the function that formats a tick
 */
export const getTimeTicks = (
  start: number,
  end: number,
  maximumTickCount: number,
) => {
  const interval = selectInterval(end - start, Math.max(1, maximumTickCount));

  return {
    ticks: getCandidateTicks(start, end, interval).filter(
      (tick) => tick >= start && tick <= end,
    ),
    formatTick: (tick: number) => formatTick(tick, interval.unit),
  };
};
