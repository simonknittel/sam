"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import {
  DateRangeInputs,
  type DateRange,
} from "@/modules/common/components/form/DateRangeInputs";
import { getLocalDateKey, ORGANIZATION_TIMEZONE } from "@sam-monorepo/domain";
import { getDateRangePresets } from "../utils/dateRangePresets";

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
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {getDateRangePresets(today, oldestLogDay).map((preset) => (
          <Button2
            key={preset.label}
            type="button"
            variant={Button2Variant.Secondary}
            onClick={() => onPreset({ from: preset.from, to: preset.to })}
          >
            {preset.label}
          </Button2>
        ))}
      </div>

      <DateRangeInputs value={value} onChange={onChange} max={today} />
    </div>
  );
};
