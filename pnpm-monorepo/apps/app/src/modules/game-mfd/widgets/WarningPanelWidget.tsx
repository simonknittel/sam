"use client";

import { GaugeFieldId } from "@sam-monorepo/domain";
import { GaugeLamp } from "../gauges/GaugeLamp";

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

export const WarningPanelWidget = () => (
  <div className="grid min-h-0 flex-1 auto-rows-fr grid-cols-5 gap-1.5">
    {LAMP_FIELD_IDS.map((fieldId) => (
      <GaugeLamp key={fieldId} fieldId={fieldId} />
    ))}
  </div>
);
