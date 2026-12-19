"use client";

import { GaugeFieldId, type DashboardWidgetType } from "@sam-monorepo/domain";
import { ControlPanel, TITLE_HEIGHT } from "../controls/ControlPanel";
import { GameControlId } from "../controls/gameControls";
import { GaugeLamp } from "../gauges/GaugeLamp";
import type { VehicleData } from "./defineVehicleWidget";
import type { StateWidgetProps } from "./widgetDefinition";

const CONTROL_IDS = [
  GameControlId.PowerMain,
  GameControlId.PowerThrusters,
  GameControlId.PowerWeapons,
  GameControlId.PowerShields,
];

/** The game has no action for these systems */
const LAMP_FIELD_IDS = [
  GaugeFieldId.PowerCoolers,
  GaugeFieldId.PowerLifeSupport,
  GaugeFieldId.PowerGravityGenerators,
  GaugeFieldId.PowerSensors,
];

const MINIMUM_HEIGHT_WITH_LAMPS = 3;
/** In cells, with the distance to the keys */
const LAMPS_HEIGHT = 0.46;

export const PowerWidget = ({
  widget,
}: StateWidgetProps<DashboardWidgetType.Power, VehicleData>) => {
  const columns = Math.min(widget.width, CONTROL_IDS.length);
  const hasLamps = widget.height >= MINIMUM_HEIGHT_WITH_LAMPS;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5">
      <ControlPanel
        controlIds={CONTROL_IDS}
        isDisplayOnly={widget.is_display_only}
        columns={columns}
        rows={Math.ceil(CONTROL_IDS.length / columns)}
        height={
          widget.height - TITLE_HEIGHT - (hasLamps ? LAMPS_HEIGHT : 0)
        }
        hasPositionTexts
      />

      {hasLamps && (
        <div className="grid h-9 grid-cols-4 gap-1.5">
          {LAMP_FIELD_IDS.map((fieldId) => (
            <GaugeLamp key={fieldId} fieldId={fieldId} />
          ))}
        </div>
      )}
    </div>
  );
};
