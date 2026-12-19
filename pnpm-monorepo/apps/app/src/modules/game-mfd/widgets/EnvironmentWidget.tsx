"use client";

import { GaugeFieldId } from "@sam-monorepo/domain";
import { GaugeLamp } from "../gauges/GaugeLamp";
import { GaugeReadout } from "../gauges/GaugeReadout";
import type { VitalsData } from "./defineVitalsWidget";

interface Props {
  readonly data: VitalsData;
}

export const EnvironmentWidget = ({ data: { vitals } }: Props) => (
  <div className="flex min-h-0 flex-1 flex-col gap-2">
    <div className="grid min-h-0 flex-1 grid-cols-[1.2fr_1fr] items-center gap-x-4">
      <GaugeReadout
        fieldId={GaugeFieldId.OutsideTemperature}
        numberClassName="text-5xl"
      />
      <div className="flex flex-col gap-3">
        <GaugeReadout fieldId={GaugeFieldId.Pressure} />
        <GaugeReadout fieldId={GaugeFieldId.Gravity} />
      </div>
    </div>

    <div className="flex items-end justify-between gap-2">
      <GaugeReadout
        fieldId={GaugeFieldId.Radiation}
        numberClassName="text-xl"
      />
      <GaugeLamp
        fieldId={GaugeFieldId.BreathableAir}
        label={vitals.has_breathable_air ? "AIR OK" : "NO AIR"}
        className="h-9 px-3"
      />
    </div>
  </div>
);
