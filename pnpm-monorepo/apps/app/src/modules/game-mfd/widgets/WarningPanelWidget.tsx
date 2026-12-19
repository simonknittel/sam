"use client";

import { GaugeFieldId, type DashboardWidgetType } from "@sam-monorepo/domain";
import { GaugeLamp } from "../gauges/GaugeLamp";
import type { VehicleData } from "./defineVehicleWidget";
import type { StateWidgetProps } from "./widgetDefinition";

/** The order of the panel in the game */
const LAMP_FIELD_IDS = [
  GaugeFieldId.WarningPower,
  GaugeFieldId.WarningWeapons,
  GaugeFieldId.WarningThrusters,
  GaugeFieldId.WarningShields,
  GaugeFieldId.WarningCoolers,
  GaugeFieldId.WarningQuantumDrive,
  GaugeFieldId.WarningRadar,
  GaugeFieldId.WarningProximity,
  GaugeFieldId.WarningHit,
  GaugeFieldId.WarningMissile,
];

/** The number of columns for a wide, a square and a high widget */
const getColumns = (width: number, height: number) => {
  if (width >= height * 5) return LAMP_FIELD_IDS.length;
  return width > height ? LAMP_FIELD_IDS.length / 2 : 2;
};

export const WarningPanelWidget = ({
  widget,
}: StateWidgetProps<DashboardWidgetType.WarningPanel, VehicleData>) => (
  <div
    className="grid min-h-0 flex-1 auto-rows-fr gap-1.5"
    style={{
      gridTemplateColumns: `repeat(${getColumns(widget.width, widget.height)}, minmax(0, 1fr))`,
    }}
  >
    {LAMP_FIELD_IDS.map((fieldId) => (
      <GaugeLamp key={fieldId} fieldId={fieldId} />
    ))}
  </div>
);
