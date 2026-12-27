"use client";

import {
  GAUGE_FIELDS,
  GaugeDisplay,
  readGaugeField,
  type DashboardWidgetSize,
  type DashboardWidgetType,
  type GaugeFieldId,
} from "@sam-monorepo/domain";
import { HudBar } from "../components/hud/HudBar";
import { HudRing } from "../components/hud/HudRing";
import { HudSvgNumber } from "../components/hud/HudSvgNumber";
import { GaugeLamp } from "../gauges/GaugeLamp";
import { GaugeNumber } from "../gauges/GaugeNumber";
import { GAUGE_PRESENTATIONS } from "../gauges/gaugePresentations";
import { GaugeText } from "../gauges/GaugeText";
import { useNumberGauge } from "../gauges/useGauge";
import { StateDisplay } from "./StateDisplay";
import type { WidgetOfType } from "./widgetDefinition";

interface Props {
  readonly widget: WidgetOfType<DashboardWidgetType.Gauge>;
}

/** A gauge fills one cell. A wide gauge has more space for a long value. */
export const GAUGE_DESIGN_SIZE: DashboardWidgetSize = { width: 1, height: 1 };

/** One value that the user selected, as a number, a bar, a ring, a lamp or a text */
export const GaugeWidget = ({ widget }: Props) => {
  const { field_id: fieldId, display } = widget;
  const label = widget.label ?? GAUGE_PRESENTATIONS[fieldId].label;
  // The ring and the lamp have the label in the drawing
  const hasTitle =
    display !== GaugeDisplay.Ring && display !== GaugeDisplay.Lamp;

  return (
    <StateDisplay
      capabilityId={GAUGE_FIELDS[fieldId].capabilityId}
      title={label}
      hasTitle={hasTitle}
      select={(state) => readGaugeField(fieldId, state)}
      emptyText="NO DATA"
      designSize={GAUGE_DESIGN_SIZE}
    >
      {() => <GaugeContent fieldId={fieldId} display={display} label={label} />}
    </StateDisplay>
  );
};

interface GaugeContentProps {
  readonly fieldId: GaugeFieldId;
  readonly display: GaugeDisplay;
  readonly label: string;
}

const GaugeContent = ({ fieldId, display, label }: GaugeContentProps) => {
  switch (display) {
    case GaugeDisplay.Number:
      return (
        <div className="flex min-h-0 flex-1 items-center">
          <GaugeNumber fieldId={fieldId} isFitted className="text-4xl" />
        </div>
      );
    case GaugeDisplay.Bar:
      return <GaugeBar fieldId={fieldId} />;
    case GaugeDisplay.Ring:
      return <GaugeRing fieldId={fieldId} label={label} />;
    case GaugeDisplay.Lamp:
      return (
        <GaugeLamp
          fieldId={fieldId}
          label={label}
          className="min-h-0 flex-1 text-lg"
        />
      );
    case GaugeDisplay.Text:
      return <GaugeText fieldId={fieldId} />;
    default:
      throw new Error(`Unknown display: ${display satisfies never}`);
  }
};

interface GaugeBarProps {
  readonly fieldId: GaugeFieldId;
}

const GaugeBar = ({ fieldId }: GaugeBarProps) => {
  const { percent, tone } = useNumberGauge(fieldId);

  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center gap-2">
      <GaugeNumber fieldId={fieldId} isFitted className="text-2xl" />
      <HudBar percent={percent} tone={tone} className="h-3.5" />
    </div>
  );
};

interface GaugeRingProps {
  readonly fieldId: GaugeFieldId;
  readonly label: string;
}

const GaugeRing = ({ fieldId, label }: GaugeRingProps) => {
  const { value, percent, tone } = useNumberGauge(fieldId);

  return (
    <svg
      viewBox="0 0 200 200"
      className="-m-1 min-h-0 flex-1"
      role="img"
      aria-label={label}
    >
      <HudRing radius={90} strokeWidth={16} percent={percent} tone={tone} />
      <HudSvgNumber value={value} tone={tone} x={100} y={112} fontSize={58} />
      <text
        x="100"
        y="142"
        fontSize={label.length > 8 ? 17 : 22}
        textAnchor="middle"
        className="text-(--hud-dim)"
      >
        {label}
      </text>
    </svg>
  );
};
