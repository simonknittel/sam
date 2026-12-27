"use client";

import type { GaugeFieldId, GaugeValue } from "@sam-monorepo/domain";
import { GameAnnunciatorState, GaugeFieldKind } from "@sam-monorepo/domain";
import { HudLamp, HudLampLevel } from "../components/hud/HudLamp";
import { getTextWidth } from "../components/hud/hudTextSize";
import { HudTone } from "../utils/hudTones";
import { useGauge } from "./useGauge";

interface Props {
  readonly fieldId: GaugeFieldId;
  /** Replaces the label of the value */
  readonly label?: string | null;
  readonly className?: string;
}

/** The space between the text and the frame, in percent of the size of the text */
const TEXT_MARGIN = 40;

/** A long label gets smaller, so that it fits into the width of the gauge or of the cell */
const getLabelFontSize = (label: string) =>
  `min(1em, 100cqw / ${(getTextWidth(label) + TEXT_MARGIN) / 100})`;

/** A lamp for a value of the kind "flag" or "annunciator" */
export const GaugeLamp = ({ fieldId, label, className }: Props) => {
  const { field, presentation, value, tone } = useGauge(fieldId);
  const shownLabel = label ?? presentation.label;
  const { level, isFlashing } =
    field.kind === GaugeFieldKind.Annunciator
      ? getAnnunciatorLight(value)
      : { level: getFlagLevel(value, tone), isFlashing: false };

  return (
    <HudLamp level={level} isFlashing={isFlashing} className={className}>
      <span style={{ fontSize: getLabelFontSize(shownLabel) }}>
        {shownLabel}
      </span>
    </HudLamp>
  );
};

const getFlagLevel = (value: GaugeValue, tone: HudTone) => {
  if (typeof value !== "boolean") return null;

  switch (tone) {
    case HudTone.Caution:
      return HudLampLevel.Caution;
    case HudTone.Alert:
    case HudTone.Warning:
      return HudLampLevel.Warning;
    case HudTone.Accent:
    case HudTone.Safe:
      return value ? HudLampLevel.On : HudLampLevel.Off;
    default:
      throw new Error(`Unknown tone: ${tone satisfies never}`);
  }
};

interface AnnunciatorLight {
  readonly level: HudLampLevel | null;
  readonly isFlashing: boolean;
}

const ANNUNCIATOR_LIGHTS: ReadonlyMap<GaugeValue, AnnunciatorLight> = new Map<
  GaugeValue,
  AnnunciatorLight
>([
  [GameAnnunciatorState.Nominal, { level: HudLampLevel.On, isFlashing: false }],
  [GameAnnunciatorState.Off, { level: HudLampLevel.Off, isFlashing: false }],
  [
    GameAnnunciatorState.MinorOn,
    { level: HudLampLevel.Caution, isFlashing: false },
  ],
  [
    GameAnnunciatorState.MinorFlashing,
    { level: HudLampLevel.Caution, isFlashing: true },
  ],
  [
    GameAnnunciatorState.MajorOn,
    { level: HudLampLevel.Warning, isFlashing: false },
  ],
  [
    GameAnnunciatorState.MajorFlashing,
    { level: HudLampLevel.Warning, isFlashing: true },
  ],
]);

const UNKNOWN_LIGHT: AnnunciatorLight = { level: null, isFlashing: false };

const getAnnunciatorLight = (value: GaugeValue) =>
  ANNUNCIATOR_LIGHTS.get(value) ?? UNKNOWN_LIGHT;
