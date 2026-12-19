"use client";

import type { DashboardWidgetType } from "@sam-monorepo/domain";
import { ControlPanel, TITLE_HEIGHT } from "../controls/ControlPanel";
import { GameControlId } from "../controls/gameControls";
import type { VehicleData } from "./defineVehicleWidget";
import type { StateWidgetProps, WidgetOfType } from "./widgetDefinition";

/** The widgets that are only a list of controls */

const FLIGHT_ASSIST_CONTROL_IDS = [
  GameControlId.Decoupled,
  GameControlId.GSafe,
  GameControlId.EnhancedStickPrecision,
  GameControlId.GravityCompensation,
  GameControlId.SpeedLimiter,
  GameControlId.CruiseControl,
  GameControlId.ProximityAssist,
  GameControlId.StabilityAssist,
  GameControlId.WindCompensation,
  GameControlId.IfcsCore,
  GameControlId.CommandBehaviour,
];

export const FlightAssistsWidget = ({
  widget,
}: StateWidgetProps<DashboardWidgetType.FlightAssists, VehicleData>) => (
  <ControlPanel
    controlIds={FLIGHT_ASSIST_CONTROL_IDS}
    isDisplayOnly={widget.is_display_only}
    columns={widget.width}
    rows={widget.height}
    height={widget.height - TITLE_HEIGHT}
  />
);

const DOOR_AND_LIGHT_CONTROL_IDS = [
  GameControlId.Doors,
  GameControlId.DoorLocks,
  GameControlId.Lights,
  GameControlId.LightAmplification,
];

export const DoorsAndLightsWidget = ({
  widget,
}: StateWidgetProps<DashboardWidgetType.DoorsAndLights, VehicleData>) => {
  const columns = Math.min(widget.width, DOOR_AND_LIGHT_CONTROL_IDS.length);

  return (
    <ControlPanel
      controlIds={DOOR_AND_LIGHT_CONTROL_IDS}
      isDisplayOnly={widget.is_display_only}
      columns={columns}
      rows={Math.min(
        widget.height,
        Math.ceil(DOOR_AND_LIGHT_CONTROL_IDS.length / columns),
      )}
      height={widget.height - TITLE_HEIGHT}
      hasPositionTexts
    />
  );
};

const MASTER_MODE_CONTROL_IDS = [GameControlId.ScmMode, GameControlId.NavMode];

const MODE_CONTROL_IDS = [
  ...MASTER_MODE_CONTROL_IDS,
  GameControlId.FlightMode,
  GameControlId.GunsMode,
  GameControlId.ScanningMode,
  GameControlId.MiningMode,
  GameControlId.QuantumMode,
  GameControlId.SalvageMode,
  GameControlId.RefuelMode,
];

/** Up to this number of cells, the widget has only the master modes */
const MAXIMUM_CELLS_OF_MASTER_MODES = 4;

interface ModesWidgetProps {
  readonly widget: WidgetOfType<DashboardWidgetType.Modes>;
}

export const ModesWidget = ({ widget }: ModesWidgetProps) => {
  const hasOnlyMasterModes =
    widget.width * widget.height <= MAXIMUM_CELLS_OF_MASTER_MODES;

  return (
    <ControlPanel
      controlIds={
        hasOnlyMasterModes ? MASTER_MODE_CONTROL_IDS : MODE_CONTROL_IDS
      }
      isDisplayOnly={widget.is_display_only}
      columns={hasOnlyMasterModes ? 2 : widget.width}
      rows={hasOnlyMasterModes ? 1 : widget.height}
      height={widget.height}
      hasIconsBeside={hasOnlyMasterModes}
    />
  );
};
