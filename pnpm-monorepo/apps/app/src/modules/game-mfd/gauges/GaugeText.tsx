"use client";

import type { GaugeFieldId } from "@sam-monorepo/domain";
import { HudText } from "../components/hud/HudText";
import { useGauge } from "./useGauge";

interface Props {
  readonly fieldId: GaugeFieldId;
  readonly className?: string;
}

/** A value of the kind "text". It fills its place. */
export const GaugeText = ({ fieldId, className }: Props) => {
  const { value, presentation } = useGauge(fieldId);
  const text = typeof value === "string" ? value : null;

  return (
    <HudText
      text={text && (presentation.formatText?.(text) ?? text)}
      className={className}
    />
  );
};
