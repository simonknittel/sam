"use client";

import {
  DateRangeInputs,
  type DateRange,
} from "@/modules/common/components/form/DateRangeInputs";
import { TimeRangePresetButtons } from "@/modules/common/components/form/TimeRangePresetButtons";
import {
  getLocalDateKey,
  getTimeRangePresetDays,
  ORGANIZATION_TIMEZONE,
  TimeRangePreset,
  type CalendarDayTimeRangePreset,
} from "@sam-monorepo/domain";

/**
 * The inputs give calendar days, thus the log analyzer offers only the presets
 * of calendar days, and "Gesamt" from the oldest log file
 */
const CALENDAR_DAY_PRESETS: readonly CalendarDayTimeRangePreset[] = [
  TimeRangePreset.Last7Days,
  TimeRangePreset.Last30Days,
  TimeRangePreset.Last90Days,
  TimeRangePreset.ThisMonth,
  TimeRangePreset.PreviousMonth,
  TimeRangePreset.ThisYear,
  TimeRangePreset.PreviousYear,
];

const isCalendarDayPreset = (
  preset: TimeRangePreset,
): preset is CalendarDayTimeRangePreset =>
  CALENDAR_DAY_PRESETS.some((candidate) => candidate === preset);

interface Props {
  readonly value: DateRange;
  readonly onChange: (value: DateRange) => void;
  readonly onPreset: (value: DateRange) => void;
  /** `YYYY-MM-DD` */
  readonly today: string;
  /** See `BrowserRuntimeState` */
  readonly oldestSessionStart: number | null;
}

/**
 * The inputs of a date range and its presets. An input reports a valid date
 * after each digit of the year, for example the year 0002, thus the form
 * applies the inputs with a button. A preset has no such step.
 */
export const DateRangeFields = ({
  value,
  onChange,
  onPreset,
  today,
  oldestSessionStart,
}: Props) => {
  /**
   * Only for the preset of all log files: the entries of the relay can be
   * older than the log files of this browser, thus the inputs have no lower
   * limit
   */
  const oldestLogDay = oldestSessionStart
    ? getLocalDateKey(new Date(oldestSessionStart), ORGANIZATION_TIMEZONE)
    : null;

  return (
    <div className="flex flex-col gap-4">
      <TimeRangePresetButtons
        presets={
          oldestLogDay
            ? [...CALENDAR_DAY_PRESETS, TimeRangePreset.All]
            : CALENDAR_DAY_PRESETS
        }
        onSelect={(preset) =>
          onPreset(
            isCalendarDayPreset(preset)
              ? getTimeRangePresetDays(preset, today)
              : { from: oldestLogDay, to: today },
          )
        }
      />

      <DateRangeInputs value={value} onChange={onChange} max={today} />
    </div>
  );
};
