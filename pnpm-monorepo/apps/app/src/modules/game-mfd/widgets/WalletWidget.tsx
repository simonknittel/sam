"use client";

import { GaugeFieldId } from "@sam-monorepo/domain";
import { GaugeNumber } from "../gauges/GaugeNumber";

export const WalletWidget = () => (
  <div className="flex min-h-0 flex-1 items-center">
    <GaugeNumber fieldId={GaugeFieldId.Balance} isFitted className="text-4xl" />
  </div>
);
