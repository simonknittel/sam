"use client";

import type { GaugeFieldId } from "@sam-monorepo/domain";
import { HudText } from "../components/hud/HudText";
import { useDashboardRuntime } from "../runtime/DashboardRuntimeContext";
import { getGaugeText } from "./gaugeText";
import { useGauge } from "./useGauge";

interface Props {
  readonly fieldId: GaugeFieldId;
  readonly className?: string;
}

/** A value of the kind "text", "code" or "time". It fills its place. */
export const GaugeText = ({ fieldId, className }: Props) => {
  const { now } = useDashboardRuntime();
  const { value } = useGauge(fieldId);

  return (
    <HudText text={getGaugeText(fieldId, value, now)} className={className} />
  );
};
