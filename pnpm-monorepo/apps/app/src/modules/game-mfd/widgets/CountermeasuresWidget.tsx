"use client";

import { GaugeFieldId } from "@sam-monorepo/domain";
import { GaugeReadout } from "../gauges/GaugeReadout";

export const CountermeasuresWidget = () => (
  <div className="grid min-h-0 flex-1 grid-cols-2 items-center">
    <GaugeReadout
      fieldId={GaugeFieldId.Decoys}
      className="items-center"
      numberClassName="text-5xl"
    />
    <GaugeReadout
      fieldId={GaugeFieldId.Noise}
      className="items-center"
      numberClassName="text-5xl"
    />
  </div>
);
