"use client";

import { DateInput } from "./DateInput";

/** Days as `YYYY-MM-DD`. Null: no day. */
export interface DateRange {
  readonly from: string | null;
  readonly to: string | null;
}

interface Props {
  readonly value: DateRange;
  readonly onChange: (value: DateRange) => void;
  /** `YYYY-MM-DD`, the last day that the inputs accept */
  readonly max: string;
}

/** The inputs "Von" and "Bis" of a range of days, next to each other */
export const DateRangeInputs = ({ value, onChange, max }: Props) => {
  return (
    <div className="flex flex-wrap gap-4">
      <div className="min-w-44 flex-1">
        <DateInput
          label="Von"
          labelClassName="text-sm text-white/60"
          className="mt-1"
          value={value.from ?? ""}
          max={value.to ?? max}
          onChange={(event) =>
            onChange({ ...value, from: event.target.value || null })
          }
        />
      </div>

      <div className="min-w-44 flex-1">
        <DateInput
          label="Bis"
          labelClassName="text-sm text-white/60"
          className="mt-1"
          value={value.to ?? ""}
          min={value.from ?? undefined}
          max={max}
          onChange={(event) =>
            onChange({ ...value, to: event.target.value || null })
          }
        />
      </div>
    </div>
  );
};
