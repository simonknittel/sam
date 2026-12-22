"use client";

import type {
  DashboardWidgetSize,
  DashboardWidgetType,
  VehicleStatus,
} from "@sam-monorepo/domain";
import { ControlPanel } from "../controls/ControlPanel";
import { GameControlId } from "../controls/gameControls";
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
  // Only some ships have it, thus it is the last key
  GameControlId.Vtol,
];

export const FlightAssistsWidget = ({
  widget,
}: StateWidgetProps<DashboardWidgetType.FlightAssists, VehicleStatus>) => (
  <ControlPanel
    controlIds={FLIGHT_ASSIST_CONTROL_IDS}
    isDisplayOnly={widget.is_display_only}
    columns={4}
    hasLowKeys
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
}: StateWidgetProps<DashboardWidgetType.DoorsAndLights, VehicleStatus>) => (
  <ControlPanel
    controlIds={DOOR_AND_LIGHT_CONTROL_IDS}
    isDisplayOnly={widget.is_display_only}
    columns={4}
    hasPositionTexts
  />
);

const MASTER_MODE_CONTROL_IDS = [GameControlId.ScmMode, GameControlId.NavMode];

/** One cell for each of the two keys, like the keys of the actions */
export const MODES_DESIGN_SIZE: DashboardWidgetSize = { width: 2, height: 1 };

interface ModesWidgetProps {
  readonly widget: WidgetOfType<DashboardWidgetType.Modes>;
}

export const ModesWidget = ({ widget }: ModesWidgetProps) => (
  <ControlPanel
    controlIds={MASTER_MODE_CONTROL_IDS}
    isDisplayOnly={widget.is_display_only}
    columns={2}
  />
);

const OPERATOR_MODE_CONTROL_IDS = [
  GameControlId.FlightMode,
  GameControlId.GunsMode,
  GameControlId.ScanningMode,
  GameControlId.QuantumMode,
  GameControlId.MiningMode,
  GameControlId.SalvageMode,
  GameControlId.RefuelMode,
];

interface OperatorModesWidgetProps {
  readonly widget: WidgetOfType<DashboardWidgetType.OperatorModes>;
}

export const OperatorModesWidget = ({ widget }: OperatorModesWidgetProps) => (
  <ControlPanel
    controlIds={OPERATOR_MODE_CONTROL_IDS}
    isDisplayOnly={widget.is_display_only}
    columns={4}
  />
);
