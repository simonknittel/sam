import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { TimeRangePreset } from "@sam-monorepo/domain";

export const TIME_RANGE_PRESET_LABELS: Readonly<
  Record<TimeRangePreset, string>
> = {
  [TimeRangePreset.Last24Hours]: "24 Stunden",
  [TimeRangePreset.Last7Days]: "7 Tage",
  [TimeRangePreset.Last30Days]: "30 Tage",
  [TimeRangePreset.Last90Days]: "90 Tage",
  [TimeRangePreset.LastYear]: "1 Jahr",
  [TimeRangePreset.ThisMonth]: "Dieser Monat",
  [TimeRangePreset.PreviousMonth]: "Letzter Monat",
  [TimeRangePreset.ThisYear]: "Dieses Jahr",
  [TimeRangePreset.PreviousYear]: "Letztes Jahr",
  [TimeRangePreset.CurrentPatch]: "Aktueller Patch",
  [TimeRangePreset.All]: "Gesamt",
};

interface Props {
  readonly presets: readonly TimeRangePreset[];
  /** Undefined: the app does not mark a preset */
  readonly activePreset?: TimeRangePreset | null;
  readonly onSelect: (preset: TimeRangePreset) => void;
}

/** A preset applies at once, without a submit button */
export const TimeRangePresetButtons = ({
  presets,
  activePreset,
  onSelect,
}: Props) => (
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
    {presets.map((preset) => {
      const isActive = preset === activePreset;

      return (
        <Button2
          key={preset}
          type="button"
          variant={isActive ? Button2Variant.Primary : Button2Variant.Secondary}
          aria-pressed={activePreset === undefined ? undefined : isActive}
          onClick={() => onSelect(preset)}
        >
          {TIME_RANGE_PRESET_LABELS[preset]}
        </Button2>
      );
    })}
  </div>
);
