import {
  GameDeploymentState,
  GameDoorLockState,
  GameDoorOpenState,
  GameMasterMode,
  GameOperatorMode,
  GameQuantumTravelState,
  type GameActionName,
  type PlayerStatusValue,
  type VehicleStatus,
  type WeaponsStatus,
} from "@sam-monorepo/domain";
import { HudIconName } from "../utils/hudIcons";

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

/**
 * A control sends the action for the wanted position, because the shown
 * position can be old. The toggle is only for a control without such actions.
 */
interface ControlActions {
  readonly on?: GameActionName;
  readonly off?: GameActionName;
  readonly toggle?: GameActionName;
}

export interface GameControl {
  readonly label: string;
  readonly icon: HudIconName;
  /** The words for the positions on and off */
  readonly positionTexts: Readonly<Record<ControlPosition, string>>;
  readonly actions: ControlActions;
  /** Null: the vehicle or the seat does not have the control */
  readonly read: (status: PlayerStatusValue) => ControlReading | null;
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

type ControlDescription = Pick<GameControl, "label" | "icon" | "actions"> &
  Partial<Pick<GameControl, "positionTexts">>;

const defineControl = (
  description: ControlDescription,
  read: GameControl["read"],
): GameControl => ({
  positionTexts: ON_OFF_TEXTS,
  ...description,
  read,
});

const defineVehicleControl = (
  description: ControlDescription,
  readPosition: (
    vehicle: VehicleStatus,
  ) => ControlPosition | boolean | null | undefined,
) =>
  defineControl(description, ({ vehicle }) => {
    const position = vehicle ? readPosition(vehicle) : undefined;
    if (position === undefined) return null;

    return {
      position: typeof position === "boolean" ? toPosition(position) : position,
      isInEffect: null,
    };
  });

const definePowerControl = (
  description: ControlDescription,
  system: "main" | "thrusters" | "weapons" | "shields",
) => defineVehicleControl(description, ({ power }) => power?.[system]);

type FlightSettingName = {
  [
    Name in keyof VehicleStatus["flight_settings"]
  ]: VehicleStatus["flight_settings"][Name] extends boolean ? never : Name;
}[keyof VehicleStatus["flight_settings"]];

/** `isInverted`: the control is on when the setting of the game is off */
const defineFlightSettingControl = (
  description: ControlDescription,
  setting: FlightSettingName,
  isInverted = false,
) =>
  defineControl(description, ({ vehicle }) => {
    if (!vehicle) return null;

    const { is_enabled, is_active } = vehicle.flight_settings[setting];
    return {
      position: toPosition(is_enabled !== isInverted),
      isInEffect: is_active !== isInverted,
    };
  });

const defineDeploymentControl = (
  description: ControlDescription,
  part: "landing_gear" | "vtol" | "transformation",
) =>
  defineVehicleControl(description, (vehicle) => {
    const state = vehicle[part];
    return state === null ? undefined : getDeploymentPosition(state);
  });

const defineWeaponControl = (
  description: ControlDescription,
  readIsOn: (settings: WeaponsStatus["settings"]) => boolean,
) =>
  defineControl(description, ({ weapons }) =>
    weapons
      ? { position: toPosition(readIsOn(weapons.settings)), isInEffect: null }
      : null,
  );

const defineMasterModeControl = (
  description: ControlDescription,
  mode: GameMasterMode,
) =>
  defineControl(description, ({ vehicle }) => {
    if (!vehicle?.master_mode) return null;

    const currentMode: GameMasterMode = vehicle.master_mode.mode;
    const isSelected = currentMode === mode;
    return {
      position: toPosition(isSelected),
      // The vehicle still changes into the mode
      isInEffect: isSelected && vehicle.master_mode.is_spooled,
    };
  });

const defineOperatorModeControl = (
  description: ControlDescription,
  mode: GameOperatorMode,
) =>
  defineControl(description, ({ vehicle, vitals }) => {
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
  });

export const GAME_CONTROLS: Readonly<Record<GameControlId, GameControl>> = {
  [GameControlId.PowerMain]: definePowerControl(
    {
      label: "MAIN",
      icon: HudIconName.Power,
      actions: {
        on: "v_power_set_on",
        off: "v_power_set_off",
        toggle: "v_power_toggle",
      },
    },
    "main",
  ),
  [GameControlId.PowerThrusters]: definePowerControl(
    {
      label: "THRUST",
      icon: HudIconName.Thrust,
      actions: {
        on: "v_power_set_thrusters_on",
        off: "v_power_set_thrusters_off",
        toggle: "v_power_toggle_thrusters",
      },
    },
    "thrusters",
  ),
  [GameControlId.PowerWeapons]: definePowerControl(
    {
      label: "WEAPONS",
      icon: HudIconName.Weapons,
      actions: {
        on: "v_power_set_weapons_on",
        off: "v_power_set_weapons_off",
        toggle: "v_power_toggle_weapons",
      },
    },
    "weapons",
  ),
  [GameControlId.PowerShields]: definePowerControl(
    {
      label: "SHIELDS",
      icon: HudIconName.Shield,
      actions: {
        on: "v_power_set_shields_on",
        off: "v_power_set_shields_off",
        toggle: "v_power_toggle_shields",
      },
    },
    "shields",
  ),

  [GameControlId.Decoupled]: defineFlightSettingControl(
    {
      label: "DECOUPLE",
      icon: HudIconName.Gimbal,
      actions: {
        on: "v_ifcs_vector_decoupling_on",
        off: "v_ifcs_vector_decoupling_off",
        toggle: "v_ifcs_vector_decoupling_toggle",
      },
    },
    "coupled",
    true,
  ),
  [GameControlId.GSafe]: defineFlightSettingControl(
    {
      label: "G-SAFE",
      icon: HudIconName.GForceLimiter,
      actions: {
        on: "v_ifcs_gsafe_on",
        off: "v_ifcs_gsafe_off",
        toggle: "v_ifcs_toggle_gforce_safety",
      },
    },
    "g_safe",
  ),
  [GameControlId.EnhancedStickPrecision]: defineFlightSettingControl(
    {
      label: "ESP",
      icon: HudIconName.Esp,
      actions: { toggle: "v_ifcs_toggle_esp" },
    },
    "esp",
  ),
  [GameControlId.GravityCompensation]: defineFlightSettingControl(
    {
      label: "GRAVCOMP",
      icon: HudIconName.Gravity,
      actions: {
        on: "v_ifcs_gravity_compensation_on",
        off: "v_ifcs_gravity_compensation_off",
        toggle: "v_ifcs_gravity_compensation_toggle",
      },
    },
    "gravity_compensation",
  ),
  [GameControlId.SpeedLimiter]: defineFlightSettingControl(
    {
      label: "SPD LIM",
      icon: HudIconName.SpeedLimiter,
      actions: {
        on: "v_ifcs_speed_limiter_on",
        off: "v_ifcs_speed_limiter_off",
        toggle: "v_ifcs_speed_limiter_toggle",
      },
    },
    "speed_limiter",
  ),
  // No source tells whether "sticky" is the cruise control, thus no explicit
  // actions
  [GameControlId.CruiseControl]: defineFlightSettingControl(
    {
      label: "CRUISE",
      icon: HudIconName.CruiseControl,
      actions: { toggle: "v_ifcs_throttle_swap_mode" },
    },
    "cruise_control",
  ),
  [GameControlId.ProximityAssist]: defineFlightSettingControl(
    {
      label: "PROX",
      icon: HudIconName.ProximityAssist,
      actions: {
        on: "v_ifcs_proximity_assist_on",
        off: "v_ifcs_proximity_assist_off",
        toggle: "v_ifcs_proximity_assist_toggle",
      },
    },
    "proximity_assist",
  ),
  [GameControlId.StabilityAssist]: defineFlightSettingControl(
    {
      label: "STAB",
      icon: HudIconName.Stability,
      actions: {
        on: "v_ifcs_stability_on",
        off: "v_ifcs_stability_off",
        toggle: "v_ifcs_stability_toggle",
      },
    },
    "stability_assist",
  ),
  [GameControlId.WindCompensation]: defineFlightSettingControl(
    {
      label: "WINDCOMP",
      icon: HudIconName.Wind,
      actions: {
        on: "v_ifcs_wind_compensation_on",
        off: "v_ifcs_wind_compensation_off",
        toggle: "v_ifcs_wind_compensation_toggle",
      },
    },
    "wind_compensation",
  ),
  [GameControlId.IfcsCore]: defineFlightSettingControl(
    {
      label: "IFCS",
      icon: HudIconName.IfcsCore,
      actions: {
        on: "v_ifcs_core_on",
        off: "v_ifcs_core_off",
        toggle: "v_ifcs_core_toggle",
      },
    },
    "ifcs_core",
  ),
  [GameControlId.CommandBehaviour]: defineFlightSettingControl(
    {
      label: "CMD",
      icon: HudIconName.CommandBehaviour,
      actions: {
        on: "v_ifcs_command_on",
        off: "v_ifcs_command_off",
        toggle: "v_ifcs_command_toggle",
      },
    },
    "command_behaviour",
  ),

  [GameControlId.LandingGear]: defineDeploymentControl(
    {
      label: "GEAR",
      icon: HudIconName.LandingGear,
      positionTexts: {
        ...ON_OFF_TEXTS,
        [ControlPosition.On]: "DOWN",
        [ControlPosition.Off]: "UP",
      },
      actions: {
        on: "v_deploy_landing_system",
        off: "v_retract_landing_system",
        toggle: "v_toggle_landing_system",
      },
    },
    "landing_gear",
  ),
  [GameControlId.Vtol]: defineDeploymentControl(
    {
      label: "VTOL",
      icon: HudIconName.Vtol,
      actions: {
        on: "v_vtol_on",
        off: "v_vtol_off",
        toggle: "v_vtol_toggle",
      },
    },
    "vtol",
  ),
  [GameControlId.Transformation]: defineDeploymentControl(
    {
      label: "XFORM",
      icon: HudIconName.Transformation,
      positionTexts: {
        ...ON_OFF_TEXTS,
        [ControlPosition.On]: "OUT",
        [ControlPosition.Off]: "IN",
      },
      actions: {
        on: "v_transform_deploy",
        off: "v_transform_retract",
        toggle: "v_transform_cycle",
      },
    },
    "transformation",
  ),

  [GameControlId.Doors]: defineVehicleControl(
    {
      label: "DOORS",
      icon: HudIconName.Doors,
      positionTexts: {
        ...ON_OFF_TEXTS,
        [ControlPosition.On]: "OPEN",
        [ControlPosition.Off]: "SHUT",
      },
      actions: {
        on: "v_open_all_doors",
        off: "v_close_all_doors",
        toggle: "v_toggle_all_doors",
      },
    },
    ({ doors }) => {
      switch (doors?.open_state) {
        case undefined:
          return undefined;
        case GameDoorOpenState.Opened:
          return true;
        case GameDoorOpenState.Closed:
          return false;
        default:
          return null;
      }
    },
  ),
  [GameControlId.DoorLocks]: defineVehicleControl(
    {
      label: "DR LOCKS",
      icon: HudIconName.DoorLocks,
      positionTexts: {
        ...ON_OFF_TEXTS,
        [ControlPosition.On]: "LOCKED",
        [ControlPosition.Off]: "FREE",
      },
      actions: {
        on: "v_lock_all_doors",
        off: "v_unlock_all_doors",
        toggle: "v_toggle_all_doorlocks",
      },
    },
    ({ doors }) => {
      switch (doors?.lock_state) {
        case undefined:
          return undefined;
        case GameDoorLockState.Locked:
          return true;
        case GameDoorLockState.Unlocked:
          return false;
        default:
          return null;
      }
    },
  ),
  [GameControlId.Lights]: defineVehicleControl(
    {
      label: "LIGHTS",
      icon: HudIconName.Lights,
      actions: { on: "v_lights_on", off: "v_lights_off", toggle: "v_lights" },
    },
    (vehicle) => vehicle.has_lights_on,
  ),
  [GameControlId.LightAmplification]: defineVehicleControl(
    {
      label: "LAMP",
      icon: HudIconName.Eye,
      actions: {
        on: "v_light_amplification_on",
        off: "v_light_amplification_off",
        toggle: "v_light_amplification_toggle",
      },
    },
    (vehicle) => vehicle.flight_settings.has_light_amplification,
  ),

  [GameControlId.FreeGimbals]: defineWeaponControl(
    {
      label: "GIMBAL",
      icon: HudIconName.Gimbal,
      actions: {
        on: "v_weapon_gimbals_state_set_unlocked",
        off: "v_weapon_gimbals_state_set_locked",
        toggle: "v_weapon_gimbals_state_toggle",
      },
    },
    (settings) => !settings.is_gimbal_locked,
  ),
  [GameControlId.StaggeredFire]: defineWeaponControl(
    {
      label: "STAGGER",
      icon: HudIconName.StaggeredFire,
      actions: {
        on: "v_weapon_staggered_fire_on",
        off: "v_weapon_staggered_fire_off",
        toggle: "v_weapon_staggered_fire_toggle",
      },
    },
    (settings) => settings.has_staggered_fire,
  ),
  [GameControlId.PrecisionLines]: defineWeaponControl(
    {
      label: "PREC LN",
      icon: HudIconName.PrecisionLines,
      actions: {
        on: "v_weapon_pip_prec_line_on",
        off: "v_weapon_pip_prec_line_off",
        toggle: "v_weapon_pip_prec_line_toggle",
      },
    },
    (settings) => settings.has_precision_lines,
  ),
  [GameControlId.SinglePip]: defineWeaponControl(
    {
      label: "PIP ONE",
      icon: HudIconName.PipMode,
      actions: {
        on: "v_weapon_pip_combination_type_set_single",
        off: "v_weapon_pip_combination_type_set_combined_weapon_group",
        toggle: "v_weapon_pip_combination_type_toggle",
      },
    },
    (settings) => settings.has_pip_single,
  ),
  [GameControlId.LagPips]: defineWeaponControl(
    {
      label: "PIP LAG",
      icon: HudIconName.LeadLag,
      actions: {
        on: "v_weapon_pip_set_lag",
        off: "v_weapon_pip_set_lead",
        toggle: "v_weapon_pip_toggle_lead_lag",
      },
    },
    (settings) => settings.has_pip_lag,
  ),
  [GameControlId.FadingPips]: defineWeaponControl(
    {
      label: "PIP FADE",
      icon: HudIconName.PipFade,
      actions: {
        on: "v_weapon_pip_fade_on",
        off: "v_weapon_pip_fade_off",
        toggle: "v_weapon_pip_fade_toggle",
      },
    },
    (settings) => settings.has_pip_fade,
  ),
  [GameControlId.MagnifiedWeaponUi]: defineWeaponControl(
    {
      label: "MAGNIFY",
      icon: HudIconName.Magnify,
      actions: {
        on: "v_weapon_ui_scale_on",
        off: "v_weapon_ui_scale_off",
        toggle: "v_weapon_ui_scale_toggle",
      },
    },
    (settings) => settings.has_magnified_ui,
  ),

  [GameControlId.ScmMode]: defineMasterModeControl(
    {
      label: "SCM",
      icon: HudIconName.ModeScm,
      actions: { on: "v_master_mode_set_scm" },
    },
    GameMasterMode.Scm,
  ),
  [GameControlId.NavMode]: defineMasterModeControl(
    {
      label: "NAV",
      icon: HudIconName.ModeNav,
      actions: { on: "v_master_mode_set_nav" },
    },
    GameMasterMode.Navigation,
  ),
  [GameControlId.FlightMode]: defineOperatorModeControl(
    {
      label: "FLIGHT",
      icon: HudIconName.Flight,
      actions: { on: "v_set_flight_mode" },
    },
    GameOperatorMode.Flight,
  ),
  [GameControlId.GunsMode]: defineOperatorModeControl(
    {
      label: "GUNS",
      icon: HudIconName.Guns,
      actions: { on: "v_set_guns_mode" },
    },
    GameOperatorMode.Combat,
  ),
  [GameControlId.ScanningMode]: defineOperatorModeControl(
    {
      label: "SCANNING",
      icon: HudIconName.Scanning,
      actions: { on: "v_set_scan_mode" },
    },
    GameOperatorMode.Scanning,
  ),
  [GameControlId.MiningMode]: defineOperatorModeControl(
    {
      label: "MINING",
      icon: HudIconName.Mining,
      actions: { on: "v_set_mining_mode" },
    },
    GameOperatorMode.Mining,
  ),
  [GameControlId.QuantumMode]: defineOperatorModeControl(
    {
      label: "QUANTUM",
      icon: HudIconName.QuantumTravel,
      actions: { on: "v_set_quantum_mode" },
    },
    GameOperatorMode.QuantumNavigation,
  ),
  [GameControlId.SalvageMode]: defineOperatorModeControl(
    {
      label: "SALVAGE",
      icon: HudIconName.Salvage,
      actions: { on: "v_set_salvage_mode" },
    },
    GameOperatorMode.Salvage,
  ),
  [GameControlId.RefuelMode]: defineOperatorModeControl(
    {
      label: "REFUEL",
      icon: HudIconName.Hydrogen,
      actions: { on: "v_set_refuel_mode" },
    },
    GameOperatorMode.Refuel,
  ),

  [GameControlId.QuantumDrive]: defineVehicleControl(
    {
      label: "QT DRIVE",
      icon: HudIconName.QuantumDrive,
      actions: { toggle: "v_toggle_qdrive_engagement" },
    },
    ({ quantum_travel }) => {
      if (!quantum_travel) return undefined;

      const state: GameQuantumTravelState = quantum_travel.state;
      if (state === GameQuantumTravelState.Unspecified) return null;

      return (
        state === GameQuantumTravelState.Aligning ||
        state === GameQuantumTravelState.Traveling
      );
    },
  ),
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

/**
 * Whether the state that the action sets is the current state, for the light
 * of an action key. Undefined: no state belongs to the action. Null: unknown.
 */
export const isActionInEffect = (
  actionName: GameActionName,
  status: PlayerStatusValue | null,
): boolean | null | undefined => {
  const control = CONTROLS_BY_ACTION.get(actionName);
  if (!control) return undefined;

  const position = status ? (control.read(status)?.position ?? null) : null;
  if (position === null || position === ControlPosition.Moving) return null;

  return control.actions.off === actionName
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
