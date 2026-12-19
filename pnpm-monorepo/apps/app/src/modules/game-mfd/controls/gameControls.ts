import {
  GameDeploymentState,
  GameDoorLockState,
  GameDoorOpenState,
  GameMasterMode,
  GameOperatorMode,
  GameQuantumTravelState,
  GaugeFieldId,
  readGaugeField,
  type GameActionName,
  type VehicleStatus,
} from "@sam-monorepo/domain";
import { GAUGE_PRESENTATIONS } from "../gauges/gaugePresentations";
import type { PlayerStatusState } from "../runtime/usePlayerStatusState";
import { GAME_ACTION_PRESENTATIONS } from "../utils/gameActionPresentations";
import type { HudIconName } from "../utils/hudIcons";

/**
 * The controls of the HUD: each one connects a state of the game with the
 * actions that change it. The control panels, the action keys and the
 * "display only" mode use this catalog, thus a new control needs only a new
 * entry. The pairs follow the field catalog of the official SDK (`fields.toml`
 * of `cig-oss/sc-stardeck-plugin`, tag `v1.0.1`).
 */
export enum GameControlId {
  PowerMain = "power_main",
  PowerThrusters = "power_thrusters",
  PowerWeapons = "power_weapons",
  PowerShields = "power_shields",

  Decoupled = "decoupled",
  GSafe = "g_safe",
  EnhancedStickPrecision = "enhanced_stick_precision",
  GravityCompensation = "gravity_compensation",
  SpeedLimiter = "speed_limiter",
  CruiseControl = "cruise_control",
  ProximityAssist = "proximity_assist",
  StabilityAssist = "stability_assist",
  WindCompensation = "wind_compensation",
  IfcsCore = "ifcs_core",
  CommandBehaviour = "command_behaviour",

  LandingGear = "landing_gear",
  Vtol = "vtol",
  Transformation = "transformation",

  Doors = "doors",
  DoorLocks = "door_locks",
  Lights = "lights",
  LightAmplification = "light_amplification",

  FreeGimbals = "free_gimbals",
  StaggeredFire = "staggered_fire",
  PrecisionLines = "precision_lines",
  SinglePip = "single_pip",
  LagPips = "lag_pips",
  FadingPips = "fading_pips",
  MagnifiedWeaponUi = "magnified_weapon_ui",

  ScmMode = "scm_mode",
  NavMode = "nav_mode",
  FlightMode = "flight_mode",
  GunsMode = "guns_mode",
  ScanningMode = "scanning_mode",
  MiningMode = "mining_mode",
  QuantumMode = "quantum_mode",
  SalvageMode = "salvage_mode",
  RefuelMode = "refuel_mode",

  QuantumDrive = "quantum_drive",
}

export enum ControlPosition {
  Off = "off",
  On = "on",
  /** For example the landing gear while it deploys */
  Moving = "moving",
}

export interface ControlReading {
  /** Null: the game sent an unknown value. Unknown is not off. */
  readonly position: ControlPosition | null;
  /**
   * The setting has an effect now. For example, the G-Safe can be on without
   * an effect. Null: the game does not tell.
   */
  readonly isInEffect: boolean | null;
}

interface SwitchActions {
  readonly on?: GameActionName;
  readonly off?: GameActionName;
  readonly toggle: GameActionName;
}

/** For a mode: the press on a different mode turns it off */
interface ModeActions {
  readonly on: GameActionName;
  readonly off?: undefined;
  readonly toggle?: undefined;
}

/**
 * A control sends the action for the wanted position, because the shown
 * position can be old. The toggle is only for a control without such actions.
 */
type ControlActions = SwitchActions | ModeActions;

export interface GameControl {
  readonly label: string;
  readonly icon: HudIconName;
  /** The words for the positions on and off */
  readonly positionTexts: Readonly<Record<ControlPosition, string>>;
  readonly actions: ControlActions;
  /** Null: the vehicle or the seat does not have the control */
  readonly read: (state: PlayerStatusState) => ControlReading | null;
}

const ON_OFF_TEXTS: GameControl["positionTexts"] = {
  [ControlPosition.On]: "ON",
  [ControlPosition.Off]: "OFF",
  [ControlPosition.Moving]: "MOVING",
};

const toPosition = (isOn: boolean) =>
  isOn ? ControlPosition.On : ControlPosition.Off;

const getDeploymentPosition = (state: GameDeploymentState) => {
  switch (state) {
    case GameDeploymentState.Deployed:
      return ControlPosition.On;
    case GameDeploymentState.Retracted:
      return ControlPosition.Off;
    case GameDeploymentState.Deploying:
    case GameDeploymentState.Retracting:
      return ControlPosition.Moving;
    default:
      return null;
  }
};

interface ControlDescription {
  readonly actions: ControlActions;
  readonly positionTexts?: Partial<GameControl["positionTexts"]>;
  readonly read: GameControl["read"];
}

/** The label and the icon are those of the action */
const defineControl = ({
  actions,
  positionTexts,
  read,
}: ControlDescription): GameControl => ({
  ...GAME_ACTION_PRESENTATIONS[actions.toggle ?? actions.on],
  positionTexts: { ...ON_OFF_TEXTS, ...positionTexts },
  actions,
  read,
});

/**
 * For a value that is on or off. The label is the label of the value. The
 * vehicle or the seat does not have the control when it gives no value.
 */
const defineFlagControl = (
  fieldId: GaugeFieldId,
  actions: ControlActions,
  readIsInEffect: (state: PlayerStatusState) => boolean | null = () => null,
): GameControl => ({
  ...defineControl({
    actions,
    read: (state) => {
      const value = readGaugeField(fieldId, state);

      return typeof value === "boolean"
        ? { position: toPosition(value), isInEffect: readIsInEffect(state) }
        : null;
    },
  }),
  label: GAUGE_PRESENTATIONS[fieldId].label,
});

const defineFlightSettingControl = (
  fieldId: GaugeFieldId,
  readIsInEffect: (settings: VehicleStatus["flight_settings"]) => boolean,
  actions: ControlActions,
) =>
  defineFlagControl(fieldId, actions, ({ value: { vehicle } }) =>
    vehicle ? readIsInEffect(vehicle.flight_settings) : null,
  );

/** `readPosition` gives undefined when the vehicle does not have the control */
const defineVehicleControl = ({
  readPosition,
  ...description
}: Omit<ControlDescription, "read"> & {
  readonly readPosition: (
    vehicle: VehicleStatus,
  ) => ControlPosition | null | undefined;
}) =>
  defineControl({
    ...description,
    read: ({ value: { vehicle } }) => {
      const position = vehicle ? readPosition(vehicle) : undefined;
      return position === undefined ? null : { position, isInEffect: null };
    },
  });

const defineDeploymentControl = (
  part: "landing_gear" | "vtol" | "transformation",
  description: Omit<ControlDescription, "read">,
) =>
  defineVehicleControl({
    ...description,
    readPosition: (vehicle) => {
      const state = vehicle[part];
      return state === null ? undefined : getDeploymentPosition(state);
    },
  });

const defineMasterModeControl = (mode: GameMasterMode, on: GameActionName) =>
  defineControl({
    actions: { on },
    read: ({ value: { vehicle } }) => {
      if (!vehicle?.master_mode) return null;

      const currentMode: GameMasterMode = vehicle.master_mode.mode;
      const isSelected = currentMode === mode;
      return {
        position: toPosition(isSelected),
        // The vehicle still changes into the mode
        isInEffect: isSelected && vehicle.master_mode.is_spooled,
      };
    },
  });

const defineOperatorModeControl = (
  mode: GameOperatorMode,
  on: GameActionName,
) =>
  defineControl({
    actions: { on },
    read: ({ value: { vehicle, vitals } }) => {
      if (!vehicle) return null;

      const currentMode: GameOperatorMode =
        vitals?.operator_mode ?? GameOperatorMode.Unspecified;
      return {
        position:
          currentMode === GameOperatorMode.Unspecified
            ? null
            : toPosition(currentMode === mode),
        isInEffect: null,
      };
    },
  });

export const GAME_CONTROLS: Readonly<Record<GameControlId, GameControl>> = {
  [GameControlId.PowerMain]: defineFlagControl(GaugeFieldId.PowerMain, {
    on: "v_power_set_on",
    off: "v_power_set_off",
    toggle: "v_power_toggle",
  }),
  [GameControlId.PowerThrusters]: defineFlagControl(
    GaugeFieldId.PowerThrusters,
    {
      on: "v_power_set_thrusters_on",
      off: "v_power_set_thrusters_off",
      toggle: "v_power_toggle_thrusters",
    },
  ),
  [GameControlId.PowerWeapons]: defineFlagControl(GaugeFieldId.PowerWeapons, {
    on: "v_power_set_weapons_on",
    off: "v_power_set_weapons_off",
    toggle: "v_power_toggle_weapons",
  }),
  [GameControlId.PowerShields]: defineFlagControl(GaugeFieldId.PowerShields, {
    on: "v_power_set_shields_on",
    off: "v_power_set_shields_off",
    toggle: "v_power_toggle_shields",
  }),

  [GameControlId.Decoupled]: defineFlightSettingControl(
    GaugeFieldId.Decoupled,
    (settings) => !settings.coupled.is_active,
    {
      on: "v_ifcs_vector_decoupling_on",
      off: "v_ifcs_vector_decoupling_off",
      toggle: "v_ifcs_vector_decoupling_toggle",
    },
  ),
  [GameControlId.GSafe]: defineFlightSettingControl(
    GaugeFieldId.GSafe,
    (settings) => settings.g_safe.is_active,
    {
      on: "v_ifcs_gsafe_on",
      off: "v_ifcs_gsafe_off",
      toggle: "v_ifcs_toggle_gforce_safety",
    },
  ),
  [GameControlId.EnhancedStickPrecision]: defineFlightSettingControl(
    GaugeFieldId.EnhancedStickPrecision,
    (settings) => settings.esp.is_active,
    { toggle: "v_ifcs_toggle_esp" },
  ),
  [GameControlId.GravityCompensation]: defineFlightSettingControl(
    GaugeFieldId.GravityCompensation,
    (settings) => settings.gravity_compensation.is_active,
    {
      on: "v_ifcs_gravity_compensation_on",
      off: "v_ifcs_gravity_compensation_off",
      toggle: "v_ifcs_gravity_compensation_toggle",
    },
  ),
  [GameControlId.SpeedLimiter]: defineFlightSettingControl(
    GaugeFieldId.SpeedLimiter,
    (settings) => settings.speed_limiter.is_active,
    {
      on: "v_ifcs_speed_limiter_on",
      off: "v_ifcs_speed_limiter_off",
      toggle: "v_ifcs_speed_limiter_toggle",
    },
  ),
  // No source tells whether "sticky" is the cruise control, thus no explicit
  // actions
  [GameControlId.CruiseControl]: defineFlightSettingControl(
    GaugeFieldId.CruiseControl,
    (settings) => settings.cruise_control.is_active,
    { toggle: "v_ifcs_throttle_swap_mode" },
  ),
  [GameControlId.ProximityAssist]: defineFlightSettingControl(
    GaugeFieldId.ProximityAssist,
    (settings) => settings.proximity_assist.is_active,
    {
      on: "v_ifcs_proximity_assist_on",
      off: "v_ifcs_proximity_assist_off",
      toggle: "v_ifcs_proximity_assist_toggle",
    },
  ),
  [GameControlId.StabilityAssist]: defineFlightSettingControl(
    GaugeFieldId.StabilityAssist,
    (settings) => settings.stability_assist.is_active,
    {
      on: "v_ifcs_stability_on",
      off: "v_ifcs_stability_off",
      toggle: "v_ifcs_stability_toggle",
    },
  ),
  [GameControlId.WindCompensation]: defineFlightSettingControl(
    GaugeFieldId.WindCompensation,
    (settings) => settings.wind_compensation.is_active,
    {
      on: "v_ifcs_wind_compensation_on",
      off: "v_ifcs_wind_compensation_off",
      toggle: "v_ifcs_wind_compensation_toggle",
    },
  ),
  [GameControlId.IfcsCore]: defineFlightSettingControl(
    GaugeFieldId.IfcsCore,
    (settings) => settings.ifcs_core.is_active,
    {
      on: "v_ifcs_core_on",
      off: "v_ifcs_core_off",
      toggle: "v_ifcs_core_toggle",
    },
  ),
  [GameControlId.CommandBehaviour]: defineFlightSettingControl(
    GaugeFieldId.CommandBehaviour,
    (settings) => settings.command_behaviour.is_active,
    {
      on: "v_ifcs_command_on",
      off: "v_ifcs_command_off",
      toggle: "v_ifcs_command_toggle",
    },
  ),

  [GameControlId.LandingGear]: defineDeploymentControl("landing_gear", {
    positionTexts: {
      [ControlPosition.On]: "DOWN",
      [ControlPosition.Off]: "UP",
    },
    actions: {
      on: "v_deploy_landing_system",
      off: "v_retract_landing_system",
      toggle: "v_toggle_landing_system",
    },
  }),
  [GameControlId.Vtol]: defineDeploymentControl("vtol", {
    actions: { on: "v_vtol_on", off: "v_vtol_off", toggle: "v_vtol_toggle" },
  }),
  [GameControlId.Transformation]: defineDeploymentControl("transformation", {
    positionTexts: { [ControlPosition.On]: "OUT", [ControlPosition.Off]: "IN" },
    actions: {
      on: "v_transform_deploy",
      off: "v_transform_retract",
      toggle: "v_transform_cycle",
    },
  }),

  [GameControlId.Doors]: defineVehicleControl({
    positionTexts: {
      [ControlPosition.On]: "OPEN",
      [ControlPosition.Off]: "SHUT",
    },
    actions: {
      on: "v_open_all_doors",
      off: "v_close_all_doors",
      toggle: "v_toggle_all_doors",
    },
    readPosition: ({ doors }) => {
      switch (doors?.open_state) {
        case undefined:
          return undefined;
        case GameDoorOpenState.Opened:
          return ControlPosition.On;
        case GameDoorOpenState.Closed:
          return ControlPosition.Off;
        default:
          return null;
      }
    },
  }),
  [GameControlId.DoorLocks]: defineVehicleControl({
    positionTexts: {
      [ControlPosition.On]: "LOCKED",
      [ControlPosition.Off]: "FREE",
    },
    actions: {
      on: "v_lock_all_doors",
      off: "v_unlock_all_doors",
      toggle: "v_toggle_all_doorlocks",
    },
    readPosition: ({ doors }) => {
      switch (doors?.lock_state) {
        case undefined:
          return undefined;
        case GameDoorLockState.Locked:
          return ControlPosition.On;
        case GameDoorLockState.Unlocked:
          return ControlPosition.Off;
        default:
          return null;
      }
    },
  }),
  [GameControlId.Lights]: defineFlagControl(GaugeFieldId.Lights, {
    on: "v_lights_on",
    off: "v_lights_off",
    toggle: "v_lights",
  }),
  [GameControlId.LightAmplification]: defineFlagControl(
    GaugeFieldId.LightAmplification,
    {
      on: "v_light_amplification_on",
      off: "v_light_amplification_off",
      toggle: "v_light_amplification_toggle",
    },
  ),

  [GameControlId.FreeGimbals]: defineFlagControl(GaugeFieldId.FreeGimbals, {
    on: "v_weapon_gimbals_state_set_unlocked",
    off: "v_weapon_gimbals_state_set_locked",
    toggle: "v_weapon_gimbals_state_toggle",
  }),
  [GameControlId.StaggeredFire]: defineFlagControl(GaugeFieldId.StaggeredFire, {
    on: "v_weapon_staggered_fire_on",
    off: "v_weapon_staggered_fire_off",
    toggle: "v_weapon_staggered_fire_toggle",
  }),
  [GameControlId.PrecisionLines]: defineFlagControl(
    GaugeFieldId.PrecisionLines,
    {
      on: "v_weapon_pip_prec_line_on",
      off: "v_weapon_pip_prec_line_off",
      toggle: "v_weapon_pip_prec_line_toggle",
    },
  ),
  [GameControlId.SinglePip]: defineFlagControl(GaugeFieldId.SinglePip, {
    on: "v_weapon_pip_combination_type_set_single",
    off: "v_weapon_pip_combination_type_set_combined_weapon_group",
    toggle: "v_weapon_pip_combination_type_toggle",
  }),
  [GameControlId.LagPips]: defineFlagControl(GaugeFieldId.LagPips, {
    on: "v_weapon_pip_set_lag",
    off: "v_weapon_pip_set_lead",
    toggle: "v_weapon_pip_toggle_lead_lag",
  }),
  [GameControlId.FadingPips]: defineFlagControl(GaugeFieldId.FadingPips, {
    on: "v_weapon_pip_fade_on",
    off: "v_weapon_pip_fade_off",
    toggle: "v_weapon_pip_fade_toggle",
  }),
  [GameControlId.MagnifiedWeaponUi]: defineFlagControl(
    GaugeFieldId.MagnifiedWeaponUi,
    {
      on: "v_weapon_ui_scale_on",
      off: "v_weapon_ui_scale_off",
      toggle: "v_weapon_ui_scale_toggle",
    },
  ),

  [GameControlId.ScmMode]: defineMasterModeControl(
    GameMasterMode.Scm,
    "v_master_mode_set_scm",
  ),
  [GameControlId.NavMode]: defineMasterModeControl(
    GameMasterMode.Navigation,
    "v_master_mode_set_nav",
  ),
  [GameControlId.FlightMode]: defineOperatorModeControl(
    GameOperatorMode.Flight,
    "v_set_flight_mode",
  ),
  [GameControlId.GunsMode]: defineOperatorModeControl(
    GameOperatorMode.Combat,
    "v_set_guns_mode",
  ),
  [GameControlId.ScanningMode]: defineOperatorModeControl(
    GameOperatorMode.Scanning,
    "v_set_scan_mode",
  ),
  [GameControlId.MiningMode]: defineOperatorModeControl(
    GameOperatorMode.Mining,
    "v_set_mining_mode",
  ),
  [GameControlId.QuantumMode]: defineOperatorModeControl(
    GameOperatorMode.QuantumNavigation,
    "v_set_quantum_mode",
  ),
  [GameControlId.SalvageMode]: defineOperatorModeControl(
    GameOperatorMode.Salvage,
    "v_set_salvage_mode",
  ),
  [GameControlId.RefuelMode]: defineOperatorModeControl(
    GameOperatorMode.Refuel,
    "v_set_refuel_mode",
  ),

  [GameControlId.QuantumDrive]: defineVehicleControl({
    actions: { toggle: "v_toggle_qdrive_engagement" },
    readPosition: ({ quantum_travel }) => {
      if (!quantum_travel) return undefined;

      const state: GameQuantumTravelState = quantum_travel.state;
      if (state === GameQuantumTravelState.Unspecified) return null;

      return toPosition(
        state === GameQuantumTravelState.Aligning ||
          state === GameQuantumTravelState.Traveling,
      );
    },
  }),
};

/**
 * The action for a press at the position. Null: a press does nothing, for
 * example while the landing gear moves, or on the mode that is on.
 */
export const getControlAction = (
  { actions }: GameControl,
  position: ControlPosition | null,
): GameActionName | null => {
  switch (position) {
    case ControlPosition.Off:
      return actions.on ?? actions.toggle ?? null;
    case ControlPosition.On:
      return actions.off ?? actions.toggle ?? null;
    case ControlPosition.Moving:
    case null:
      return null;
    default:
      throw new Error(`Unknown control position: ${position satisfies never}`);
  }
};

/** What a state of the game tells about an action key */
export interface ActionReading {
  /** Null: unknown */
  readonly position: ControlPosition | null;
  /**
   * Whether the state that the action sets is the current state, for the light
   * of the key. Null: unknown.
   */
  readonly isInEffect: boolean | null;
  /** The action changes the position at each press */
  readonly isToggle: boolean;
  /**
   * The action for a press. For a toggle, it is the action for the wanted
   * position, because the shown position can be old.
   */
  readonly requestedActionName: GameActionName;
}

/** Null: no state belongs to the action */
export const readAction = (
  actionName: GameActionName,
  state: PlayerStatusState | null,
): ActionReading | null => {
  const control = CONTROLS_BY_ACTION.get(actionName);
  if (!control) return null;

  const position = state ? (control.read(state)?.position ?? null) : null;
  const isToggle = control.actions.toggle === actionName;

  return {
    position,
    isInEffect: isPositionOfAction(control, actionName, position),
    isToggle,
    requestedActionName:
      (isToggle ? getControlAction(control, position) : null) ?? actionName,
  };
};

const isPositionOfAction = (
  { actions }: GameControl,
  actionName: GameActionName,
  position: ControlPosition | null,
) => {
  if (position === null || position === ControlPosition.Moving) return null;

  return actions.off === actionName
    ? position === ControlPosition.Off
    : position === ControlPosition.On;
};

const CONTROLS_BY_ACTION: ReadonlyMap<GameActionName, GameControl> = new Map(
  Object.values(GAME_CONTROLS).flatMap((control) =>
    Object.values(control.actions).map(
      (actionName: GameActionName) => [actionName, control] as const,
    ),
  ),
);
