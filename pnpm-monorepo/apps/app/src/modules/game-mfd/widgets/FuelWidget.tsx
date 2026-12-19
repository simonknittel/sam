"use client";

import { GaugeFieldId } from "@sam-monorepo/domain";
import { GaugeBarRow } from "../gauges/GaugeBarRow";

export const FuelWidget = () => (
  <div className="flex min-h-0 flex-1 flex-col justify-around">
    <GaugeBarRow fieldId={GaugeFieldId.HydrogenFuel} isSlanted />
    <GaugeBarRow fieldId={GaugeFieldId.QuantumFuel} isSlanted />
  </div>
);
