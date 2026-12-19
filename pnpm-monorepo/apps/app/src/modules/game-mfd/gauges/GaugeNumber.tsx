"use client";

import type { GaugeFieldId } from "@sam-monorepo/domain";
import { HudNumber } from "../components/hud/HudNumber";
import { formatGaugeNumber } from "./formatGaugeNumber";
import { useNumberGauge } from "./useGauge";

interface Props {
  readonly fieldId: GaugeFieldId;
  readonly hasUnit?: boolean;
  readonly hasSign?: boolean;
  readonly className?: string;
}

/** The value as a number with its unit, in the color of its limits */
export const GaugeNumber = ({
  fieldId,
  hasUnit = true,
  hasSign,
  className,
}: Props) => {
  const { field, presentation, value, tone } = useNumberGauge(fieldId);

  return (
    <HudNumber
      value={value}
      fractionDigits={presentation.fractionDigits}
      format={(shownValue) => {
        const { text, unit } = formatGaugeNumber(
          shownValue,
          field.unit,
          presentation.fractionDigits,
        );
        return { text, unit: hasUnit ? unit : null };
      }}
      hasSign={hasSign}
      tone={tone}
      className={className}
    />
  );
};
