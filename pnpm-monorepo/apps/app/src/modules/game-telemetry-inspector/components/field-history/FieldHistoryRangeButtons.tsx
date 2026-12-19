import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { FieldHistoryRange } from "@sam-monorepo/domain";

const RANGE_LABELS: Readonly<Record<FieldHistoryRange, string>> = {
  [FieldHistoryRange.OneHour]: "1 Stunde",
  [FieldHistoryRange.EightHours]: "8 Stunden",
  [FieldHistoryRange.OneDay]: "24 Stunden",
  [FieldHistoryRange.SevenDays]: "7 Tage",
};

interface Props {
  readonly ranges: readonly FieldHistoryRange[];
  readonly value: FieldHistoryRange;
  readonly onChange: (range: FieldHistoryRange) => void;
}

export const FieldHistoryRangeButtons = ({
  ranges,
  value,
  onChange,
}: Props) => (
  <div role="group" aria-label="Zeitraum" className="flex flex-wrap gap-2">
    {ranges.map((range) => (
      <Button2
        key={range}
        type="button"
        variant={
          range === value ? Button2Variant.Primary : Button2Variant.Secondary
        }
        aria-pressed={range === value}
        onClick={() => onChange(range)}
      >
        {RANGE_LABELS[range]}
      </Button2>
    ))}
  </div>
);
