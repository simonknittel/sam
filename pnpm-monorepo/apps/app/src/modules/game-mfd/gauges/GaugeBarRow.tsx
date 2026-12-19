"use client";

import type { GaugeFieldId } from "@sam-monorepo/domain";
import { HudBar } from "../components/hud/HudBar";
import { HudIcon } from "../components/hud/HudIcon";
import { HudLabel } from "../components/hud/HudLabel";
import { GaugeNumber } from "./GaugeNumber";
import { useNumberGauge } from "./useGauge";

interface Props {
  readonly fieldId: GaugeFieldId;
  readonly isSlanted?: boolean;
}

/** One value in a row: the icon, the label with a bar, and the number */
export const GaugeBarRow = ({ fieldId, isSlanted }: Props) => {
  const { presentation, percent, tone } = useNumberGauge(fieldId);

  return (
    <div className="flex items-center gap-3">
      {presentation.icon && (
        <HudIcon
          name={presentation.icon}
          className="size-8 shrink-0 text-(--hud-accent)"
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <HudLabel>{presentation.label}</HudLabel>
        <HudBar
          percent={percent}
          tone={tone}
          isSlanted={isSlanted}
          className="h-4"
        />
      </div>

      <GaugeNumber
        fieldId={fieldId}
        className="w-[2.4em] shrink-0 text-right text-3xl"
      />
    </div>
  );
};
