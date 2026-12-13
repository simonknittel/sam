"use client";

import { Button2 } from "@/modules/common/components/Button2";
import {
  DateRangeInputs,
  type DateRange,
} from "@/modules/common/components/form/DateRangeInputs";
import { TimeRangePresetButtons } from "@/modules/common/components/form/TimeRangePresetButtons";
import {
  getLocalDateKey,
  ORGANIZATION_TIMEZONE,
  TimeRangePreset,
} from "@sam-monorepo/domain";
import { useState, type SubmitEvent } from "react";
import { WalletRangeKind, type WalletRange } from "../utils/walletRange";

interface Props {
  readonly range: WalletRange;
  readonly isCurrentPatchAvailable: boolean;
  readonly onPreset: (preset: TimeRangePreset) => void;
  readonly onDays: (days: { from: string; to: string }) => void;
}

/**
 * The presets apply at once. An input of a date reports a valid date after
 * each digit of the year, thus the form applies the days with a button.
 */
export const RangeForm = ({
  range,
  isCurrentPatchAvailable,
  onPreset,
  onDays,
}: Props) => {
  const today = getLocalDateKey(new Date(), ORGANIZATION_TIMEZONE);
  const [days, setDays] = useState<DateRange>(
    range.kind === WalletRangeKind.Days ? range.days : { from: null, to: null },
  );

  const presets = Object.values(TimeRangePreset).filter(
    (preset) =>
      preset !== TimeRangePreset.CurrentPatch || isCurrentPatchAvailable,
  );

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (days.from && days.to) onDays({ from: days.from, to: days.to });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <TimeRangePresetButtons
        presets={presets}
        activePreset={
          range.kind === WalletRangeKind.Preset ? range.preset : null
        }
        onSelect={onPreset}
      />

      <DateRangeInputs value={days} onChange={setDays} max={today} />

      <div className="flex justify-end">
        <Button2 type="submit" disabled={!days.from || !days.to}>
          Anwenden
        </Button2>
      </div>
    </form>
  );
};
