import {
  CapabilityId,
  type StateCapabilityId,
} from "../remoteControlProgram/catalog.js";
import { GameAnnunciatorState } from "../remoteControlProgram/gameTelemetryDefinitions.js";
import type {
  GameDebugInfo,
  PlayerStatusValue,
  PlayerVitals,
  StatValue,
  StateValue,
  VehicleStatus,
  WeaponsStatus,
} from "../remoteControlProgram/stateValues.js";

/**
 * The values that a gauge of the Game MFD can show. The ids are immutable
 * data: the stored dashboards contain them. They are not the paths of the
 * fields (see `STATE_FIELD_DEFINITIONS`), because a new version of a
 * capability can move a path.
 */
export enum GaugeFieldId {
  Health = "health",
  Oxygen = "oxygen",
  Hunger = "hunger",
  Thirst = "thirst",
  BodyTemperature = "body_temperature",
  HeartRate = "heart_rate",
  Gravity = "gravity",
  Pressure = "pressure",
  OutsideTemperature = "outside_temperature",
  Radiation = "radiation",
  BreathableAir = "breathable_air",
  CrimeStat = "crime_stat",

  Speed = "speed",
  VerticalSpeed = "vertical_speed",
  Heading = "heading",
  AltitudeAboveGround = "altitude_above_ground",
  AltitudeAboveSeaLevel = "altitude_above_sea_level",
  AtmosphericDensity = "atmospheric_density",
  GForce = "g_force",
  GForcePeak = "g_force_peak",
  HydrogenFuel = "hydrogen_fuel",
  QuantumFuel = "quantum_fuel",
  BoostOutput = "boost_output",
  BoostReserves = "boost_reserves",
  BoostEngaged = "boost_engaged",
  BoostCritical = "boost_critical",
  Hull = "hull",
  Shields = "shields",
  Decoys = "decoys",
  Noise = "noise",
  Landed = "landed",
  Lights = "lights",
  LightAmplification = "light_amplification",
  MasterModeSpooled = "master_mode_spooled",

  PowerMain = "power_main",
  PowerThrusters = "power_thrusters",
  PowerWeapons = "power_weapons",
  PowerShields = "power_shields",
  PowerCoolers = "power_coolers",
  PowerLifeSupport = "power_life_support",
  PowerGravityGenerators = "power_gravity_generators",
  PowerSensors = "power_sensors",

  Decoupled = "decoupled",
  EnhancedStickPrecision = "enhanced_stick_precision",
  GravityCompensation = "gravity_compensation",
  GSafe = "g_safe",
  CruiseControl = "cruise_control",
  SpeedLimiter = "speed_limiter",
  ProximityAssist = "proximity_assist",
  LandingProximityAssist = "landing_proximity_assist",
  StabilityAssist = "stability_assist",
  IfcsCore = "ifcs_core",
  WindCompensation = "wind_compensation",
  CommandBehaviour = "command_behaviour",
  SpacebrakeBoost = "spacebrake_boost",
  GSafeOffWhileBoosting = "g_safe_off_while_boosting",
  AdvancedHudScm = "advanced_hud_scm",
  AdvancedHudNav = "advanced_hud_nav",
  AdvancedHudLabels = "advanced_hud_labels",
  CoursePrediction = "course_prediction",

  QuantumSpool = "quantum_spool",
  QuantumCalibration = "quantum_calibration",
  QuantumTimeToArrival = "quantum_time_to_arrival",
  QuantumDistance = "quantum_distance",

  WarningPower = "warning_power",
  WarningWeapons = "warning_weapons",
  WarningThrusters = "warning_thrusters",
  WarningShields = "warning_shields",
  WarningCoolers = "warning_coolers",
  WarningQuantumDrive = "warning_quantum_drive",
  WarningRadar = "warning_radar",
  WarningProximity = "warning_proximity",
  WarningHit = "warning_hit",
  WarningMissile = "warning_missile",

  FreeGimbals = "free_gimbals",
  StaggeredFire = "staggered_fire",
  PrecisionLines = "precision_lines",
  SinglePip = "single_pip",
  LagPips = "lag_pips",
  FadingPips = "fading_pips",
  MagnifiedWeaponUi = "magnified_weapon_ui",

  ArmisticeZone = "armistice_zone",
  Balance = "balance",
  FrameRate = "frame_rate",
  ServerFrameRate = "server_frame_rate",
  Ping = "ping",
}

export enum GaugeFieldKind {
  Number = "number",
  /** On or off */
  Flag = "flag",
  /** A warning lamp of the game: the value is a `GameAnnunciatorState` */
  Annunciator = "annunciator",
}

/** The unit of the value that `readGaugeField()` gives */
export enum GaugeUnit {
  Percent = "percent",
  Degrees = "degrees",
  Celsius = "celsius",
  /** The standard gravity */
  StandardGravity = "standard_gravity",
  BeatsPerMinute = "beats_per_minute",
  Hectopascals = "hectopascals",
  KilometersPerHour = "kilometers_per_hour",
  MetersPerSecond = "meters_per_second",
  Meters = "meters",
  KilogramsPerCubicMeter = "kilograms_per_cubic_meter",
  Seconds = "seconds",
  Milliseconds = "milliseconds",
  FramesPerSecond = "frames_per_second",
  AlphaUec = "alpha_uec",
}

export enum GaugeDisplay {
  Number = "number",
  Bar = "bar",
  Ring = "ring",
  Lamp = "lamp",
}

/** Null: unknown. An unknown value is not 0 and not "off". */
export type GaugeValue = number | boolean | null;

export interface GaugeField {
  /** English, like the terms of the game */
  readonly name: string;
  readonly capabilityId: StateCapabilityId;
  readonly kind: GaugeFieldKind;
  /** Null for a value without a unit */
  readonly unit: GaugeUnit | null;
  /** The value of a full bar or ring. Null without a fixed maximum. */
  readonly maximum: number | null;
  readonly read: (state: StateValue) => GaugeValue;
}

type PlayerStatusReader = (value: PlayerStatusValue) => GaugeValue;
type VitalsReader = (vitals: PlayerVitals) => GaugeValue;
type VehicleReader = (vehicle: VehicleStatus) => GaugeValue;

type GaugeFieldDescription = Pick<
  GaugeField,
  "name" | "kind" | "unit" | "maximum"
>;

const MAXIMUM_PERCENT = 100;
const MAXIMUM_CRIME_STAT = 5;
const KILOMETERS_PER_HOUR_PER_METER_PER_SECOND = 3.6;
const HECTOPASCALS_PER_ATMOSPHERE = 1013.25;

const describeNumber = (
  name: string,
  unit: GaugeUnit | null,
  maximum: number | null = null,
): GaugeFieldDescription => ({
  name,
  kind: GaugeFieldKind.Number,
  unit,
  maximum,
});

const describePercent = (name: string) =>
  describeNumber(name, GaugeUnit.Percent, MAXIMUM_PERCENT);

const describeFlag = (name: string): GaugeFieldDescription => ({
  name,
  kind: GaugeFieldKind.Flag,
  unit: null,
  maximum: null,
});

const toPercent = (ratio: number | null) =>
  ratio === null ? null : ratio * MAXIMUM_PERCENT;

const toStatPercent = ({ current, maximum }: StatValue) =>
  maximum > 0 ? toPercent(current / maximum) : null;

const createPlayerStatusField = (
  description: GaugeFieldDescription,
  read: PlayerStatusReader,
): GaugeField => ({
  ...description,
  capabilityId: CapabilityId.PlayerStatus,
  read: (state) =>
    state.capability_id === CapabilityId.PlayerStatus
      ? read(state.value)
      : null,
});

const createVitalsField = (
  description: GaugeFieldDescription,
  read: VitalsReader,
) =>
  createPlayerStatusField(description, ({ vitals }) =>
    vitals ? read(vitals) : null,
  );

const createVehicleField = (
  description: GaugeFieldDescription,
  read: VehicleReader,
) =>
  createPlayerStatusField(description, ({ vehicle }) =>
    vehicle ? read(vehicle) : null,
  );

const createPowerField = (
  name: string,
  system: keyof NonNullable<VehicleStatus["power"]>,
) =>
  createVehicleField(
    describeFlag(name),
    ({ power }) => power?.[system] ?? null,
  );

type FlightSettingName = {
  [
    Name in keyof VehicleStatus["flight_settings"]
  ]: VehicleStatus["flight_settings"][Name] extends boolean ? never : Name;
}[keyof VehicleStatus["flight_settings"]];

/** The setting of the pilot, also while it is not in effect */
const createFlightSettingField = (name: string, setting: FlightSettingName) =>
  createVehicleField(
    describeFlag(name),
    (vehicle) => vehicle.flight_settings[setting].is_enabled,
  );

const KNOWN_ANNUNCIATOR_STATES: ReadonlySet<number> = new Set([
  GameAnnunciatorState.Nominal,
  GameAnnunciatorState.Off,
  GameAnnunciatorState.MinorFlashing,
  GameAnnunciatorState.MinorOn,
  GameAnnunciatorState.MajorFlashing,
  GameAnnunciatorState.MajorOn,
]);

const createAnnunciatorField = (
  name: string,
  lamp: keyof NonNullable<VehicleStatus["annunciators"]>,
) =>
  createVehicleField(
    { name, kind: GaugeFieldKind.Annunciator, unit: null, maximum: null },
    ({ annunciators }) => {
      const state = annunciators?.[lamp];
      return state !== undefined && KNOWN_ANNUNCIATOR_STATES.has(state)
        ? state
        : null;
    },
  );

const createWeaponSettingField = (
  name: string,
  read: (settings: WeaponsStatus["settings"]) => boolean,
) =>
  createPlayerStatusField(describeFlag(name), ({ weapons }) =>
    weapons ? read(weapons.settings) : null,
  );

const createDebugField = (
  description: GaugeFieldDescription,
  read: (debug: GameDebugInfo) => number,
): GaugeField => ({
  ...description,
  capabilityId: CapabilityId.GameSession,
  read: (state) =>
    state.capability_id === CapabilityId.GameSession && state.value.debug
      ? read(state.value.debug)
      : null,
});

/**
 * The names and the units follow the field catalog of the official SDK
 * (`fields.toml` of `cig-oss/starcitizen-sdk`, tag `sc-5.0.4`)
 */
export const GAUGE_FIELDS: Readonly<Record<GaugeFieldId, GaugeField>> = {
  [GaugeFieldId.Health]: createVitalsField(
    describePercent("Health"),
    ({ health }) => toStatPercent(health),
  ),
  [GaugeFieldId.Oxygen]: createVitalsField(
    describePercent("Blood Oxygen"),
    ({ oxygen }) => toStatPercent(oxygen),
  ),
  [GaugeFieldId.Hunger]: createVitalsField(
    describePercent("Hunger"),
    ({ hunger }) => toStatPercent(hunger),
  ),
  [GaugeFieldId.Thirst]: createVitalsField(
    describePercent("Thirst"),
    ({ thirst }) => toStatPercent(thirst),
  ),
  [GaugeFieldId.BodyTemperature]: createVitalsField(
    describeNumber("Body Temperature", GaugeUnit.Celsius),
    (vitals) => vitals.body_temperature,
  ),
  [GaugeFieldId.HeartRate]: createVitalsField(
    describeNumber("Heart Rate", GaugeUnit.BeatsPerMinute),
    (vitals) => vitals.heart_rate,
  ),
  [GaugeFieldId.Gravity]: createVitalsField(
    describeNumber("Local Gravity", GaugeUnit.StandardGravity),
    (vitals) => vitals.gravity,
  ),
  [GaugeFieldId.Pressure]: createVitalsField(
    describeNumber("Atmospheric Pressure", GaugeUnit.Hectopascals),
    (vitals) => vitals.pressure * HECTOPASCALS_PER_ATMOSPHERE,
  ),
  [GaugeFieldId.OutsideTemperature]: createVitalsField(
    describeNumber("External Temperature", GaugeUnit.Celsius),
    (vitals) => vitals.outside_temperature,
  ),
  // The official catalog gives no unit
  [GaugeFieldId.Radiation]: createVitalsField(
    describeNumber("Ambient Radiation", null),
    (vitals) => vitals.ambient_radiation_rate,
  ),
  [GaugeFieldId.BreathableAir]: createVitalsField(
    describeFlag("Breathable Atmosphere"),
    (vitals) => vitals.has_breathable_air,
  ),
  [GaugeFieldId.CrimeStat]: createVitalsField(
    describeNumber("CrimeStat", null, MAXIMUM_CRIME_STAT),
    (vitals) => vitals.crime_stat,
  ),

  [GaugeFieldId.Speed]: createVehicleField(
    describeNumber("Speed", GaugeUnit.KilometersPerHour),
    ({ speed }) => speed * KILOMETERS_PER_HOUR_PER_METER_PER_SECOND,
  ),
  [GaugeFieldId.VerticalSpeed]: createVehicleField(
    describeNumber("Vertical Speed", GaugeUnit.MetersPerSecond),
    (vehicle) => vehicle.vertical_speed,
  ),
  [GaugeFieldId.Heading]: createVehicleField(
    describeNumber("Heading", GaugeUnit.Degrees),
    ({ heading }) => heading,
  ),
  [GaugeFieldId.AltitudeAboveGround]: createVehicleField(
    describeNumber("Radar Altitude", GaugeUnit.Meters),
    (vehicle) => vehicle.altitude_above_ground,
  ),
  [GaugeFieldId.AltitudeAboveSeaLevel]: createVehicleField(
    describeNumber("Altitude", GaugeUnit.Meters),
    (vehicle) => vehicle.altitude_above_sea_level,
  ),
  [GaugeFieldId.AtmosphericDensity]: createVehicleField(
    describeNumber("Atmospheric Density", GaugeUnit.KilogramsPerCubicMeter),
    (vehicle) => vehicle.atmospheric_density,
  ),
  [GaugeFieldId.GForce]: createVehicleField(
    describeNumber("G-Force", GaugeUnit.StandardGravity),
    (vehicle) => vehicle.g_load,
  ),
  [GaugeFieldId.GForcePeak]: createVehicleField(
    describeNumber("Peak G-Force", GaugeUnit.StandardGravity),
    (vehicle) => vehicle.g_load_peak,
  ),
  [GaugeFieldId.HydrogenFuel]: createVehicleField(
    describePercent("Hydrogen Fuel"),
    (vehicle) => toPercent(vehicle.hydrogen_fuel),
  ),
  [GaugeFieldId.QuantumFuel]: createVehicleField(
    describePercent("Quantum Fuel"),
    (vehicle) => toPercent(vehicle.quantum_fuel),
  ),
  [GaugeFieldId.BoostOutput]: createVehicleField(
    describePercent("Boost Output"),
    ({ boost }) => toPercent(boost.output),
  ),
  [GaugeFieldId.BoostReserves]: createVehicleField(
    describePercent("Boost Reserves"),
    ({ boost }) => toPercent(boost.reserves),
  ),
  [GaugeFieldId.BoostEngaged]: createVehicleField(
    describeFlag("Boost Engaged"),
    ({ boost }) => boost.is_engaged,
  ),
  [GaugeFieldId.BoostCritical]: createVehicleField(
    describeFlag("Boost Reserves Critical"),
    ({ boost }) => boost.is_critical,
  ),
  [GaugeFieldId.Hull]: createVehicleField(
    describePercent("Hull Health"),
    (vehicle) => toPercent(vehicle.hull_health),
  ),
  [GaugeFieldId.Shields]: createVehicleField(
    describePercent("Shield Level"),
    ({ shields }) => toPercent(shields?.total ?? null),
  ),
  [GaugeFieldId.Decoys]: createVehicleField(
    describeNumber("Decoys", null),
    ({ countermeasures }) => countermeasures?.decoys ?? null,
  ),
  [GaugeFieldId.Noise]: createVehicleField(
    describeNumber("Noise", null),
    ({ countermeasures }) => countermeasures?.noise ?? null,
  ),
  [GaugeFieldId.Landed]: createVehicleField(
    describeFlag("Landed"),
    (vehicle) => vehicle.is_landed,
  ),
  [GaugeFieldId.Lights]: createVehicleField(
    describeFlag("Exterior Lights"),
    (vehicle) => vehicle.has_lights_on,
  ),
  [GaugeFieldId.LightAmplification]: createVehicleField(
    describeFlag("Cockpit Light Amplification"),
    (vehicle) => vehicle.flight_settings.has_light_amplification,
  ),
  [GaugeFieldId.MasterModeSpooled]: createVehicleField(
    describeFlag("Master Mode Spooled"),
    (vehicle) => vehicle.master_mode?.is_spooled ?? null,
  ),

  [GaugeFieldId.PowerMain]: createPowerField("Powerplants", "main"),
  [GaugeFieldId.PowerThrusters]: createPowerField("Engines", "thrusters"),
  [GaugeFieldId.PowerWeapons]: createPowerField("Weapons Power", "weapons"),
  [GaugeFieldId.PowerShields]: createPowerField("Shields Power", "shields"),
  [GaugeFieldId.PowerCoolers]: createPowerField("Coolers", "coolers"),
  [GaugeFieldId.PowerLifeSupport]: createPowerField(
    "Life Support",
    "life_support",
  ),
  [GaugeFieldId.PowerGravityGenerators]: createPowerField(
    "Gravity Generators",
    "gravity_generators",
  ),
  [GaugeFieldId.PowerSensors]: createPowerField("Sensors", "sensors"),

  // The opposite of the field of the game
  [GaugeFieldId.Decoupled]: createVehicleField(
    describeFlag("Decoupled Flight Mode"),
    (vehicle) => !vehicle.flight_settings.coupled.is_enabled,
  ),
  [GaugeFieldId.EnhancedStickPrecision]: createFlightSettingField(
    "Enhanced Stick Precision",
    "esp",
  ),
  [GaugeFieldId.GravityCompensation]: createFlightSettingField(
    "Gravity Compensation",
    "gravity_compensation",
  ),
  [GaugeFieldId.GSafe]: createFlightSettingField("G-Safe", "g_safe"),
  [GaugeFieldId.CruiseControl]: createFlightSettingField(
    "Cruise Control",
    "cruise_control",
  ),
  [GaugeFieldId.SpeedLimiter]: createFlightSettingField(
    "Speed Limiter",
    "speed_limiter",
  ),
  [GaugeFieldId.ProximityAssist]: createFlightSettingField(
    "Proximity Assist",
    "proximity_assist",
  ),
  [GaugeFieldId.LandingProximityAssist]: createFlightSettingField(
    "Proximity Assist (Landing)",
    "landing_proximity_assist",
  ),
  [GaugeFieldId.StabilityAssist]: createFlightSettingField(
    "Stability Assist",
    "stability_assist",
  ),
  [GaugeFieldId.IfcsCore]: createFlightSettingField("IFCS Core", "ifcs_core"),
  [GaugeFieldId.WindCompensation]: createFlightSettingField(
    "Wind Compensation",
    "wind_compensation",
  ),
  [GaugeFieldId.CommandBehaviour]: createFlightSettingField(
    "Command Behaviour",
    "command_behaviour",
  ),
  [GaugeFieldId.SpacebrakeBoost]: createVehicleField(
    describeFlag("Spacebrake Engages Boost"),
    (vehicle) => vehicle.flight_settings.has_spacebrake_boost,
  ),
  [GaugeFieldId.GSafeOffWhileBoosting]: createVehicleField(
    describeFlag("G-Safe Disabled By Boost"),
    (vehicle) => vehicle.flight_settings.has_g_safe_off_while_boosting,
  ),
  [GaugeFieldId.AdvancedHudScm]: createVehicleField(
    describeFlag("Advanced HUD (SCM)"),
    (vehicle) => vehicle.flight_settings.has_advanced_hud_scm,
  ),
  [GaugeFieldId.AdvancedHudNav]: createVehicleField(
    describeFlag("Advanced HUD (NAV)"),
    (vehicle) => vehicle.flight_settings.has_advanced_hud_nav,
  ),
  [GaugeFieldId.AdvancedHudLabels]: createVehicleField(
    describeFlag("Advanced HUD Labels"),
    (vehicle) => vehicle.flight_settings.has_advanced_hud_labels,
  ),
  [GaugeFieldId.CoursePrediction]: createVehicleField(
    describeFlag("Course Prediction"),
    (vehicle) => vehicle.flight_settings.has_course_prediction,
  ),

  [GaugeFieldId.QuantumSpool]: createVehicleField(
    describePercent("Quantum Spool"),
    (vehicle) => toPercent(vehicle.quantum_travel?.spool ?? null),
  ),
  [GaugeFieldId.QuantumCalibration]: createVehicleField(
    describePercent("Quantum Calibration"),
    (vehicle) => toPercent(vehicle.quantum_travel?.calibration ?? null),
  ),
  [GaugeFieldId.QuantumTimeToArrival]: createVehicleField(
    describeNumber("Quantum Arrival In", GaugeUnit.Seconds),
    (vehicle) => vehicle.quantum_travel?.time_to_arrival_seconds ?? null,
  ),
  [GaugeFieldId.QuantumDistance]: createVehicleField(
    describeNumber("Quantum Distance Left", GaugeUnit.Meters),
    (vehicle) => vehicle.quantum_travel?.distance_meters ?? null,
  ),

  [GaugeFieldId.WarningPower]: createAnnunciatorField(
    "Power Annunciator",
    "power",
  ),
  [GaugeFieldId.WarningWeapons]: createAnnunciatorField(
    "Weapons Annunciator",
    "weapons",
  ),
  [GaugeFieldId.WarningThrusters]: createAnnunciatorField(
    "Thrusters Annunciator",
    "thrusters",
  ),
  [GaugeFieldId.WarningShields]: createAnnunciatorField(
    "Shields Annunciator",
    "shields",
  ),
  [GaugeFieldId.WarningCoolers]: createAnnunciatorField(
    "Cooling Annunciator",
    "coolers",
  ),
  [GaugeFieldId.WarningQuantumDrive]: createAnnunciatorField(
    "Quantum Drive Annunciator",
    "quantum_drive",
  ),
  [GaugeFieldId.WarningRadar]: createAnnunciatorField(
    "Radar Annunciator",
    "radar",
  ),
  [GaugeFieldId.WarningProximity]: createAnnunciatorField(
    "Proximity Annunciator",
    "proximity",
  ),
  [GaugeFieldId.WarningHit]: createAnnunciatorField("Hit Annunciator", "hit"),
  [GaugeFieldId.WarningMissile]: createAnnunciatorField(
    "Missile Annunciator",
    "missile",
  ),

  // The opposite of the field of the game
  [GaugeFieldId.FreeGimbals]: createWeaponSettingField(
    "Weapon Gimbals",
    (settings) => !settings.is_gimbal_locked,
  ),
  [GaugeFieldId.StaggeredFire]: createWeaponSettingField(
    "Staggered Fire",
    (settings) => settings.has_staggered_fire,
  ),
  [GaugeFieldId.PrecisionLines]: createWeaponSettingField(
    "Precision Aiming Lines",
    (settings) => settings.has_precision_lines,
  ),
  [GaugeFieldId.SinglePip]: createWeaponSettingField(
    "Single Pip Mode",
    (settings) => settings.has_pip_single,
  ),
  [GaugeFieldId.LagPips]: createWeaponSettingField(
    "Lag Pips",
    (settings) => settings.has_pip_lag,
  ),
  [GaugeFieldId.FadingPips]: createWeaponSettingField(
    "Fading Pips",
    (settings) => settings.has_pip_fade,
  ),
  [GaugeFieldId.MagnifiedWeaponUi]: createWeaponSettingField(
    "Magnified Weapon UI",
    (settings) => settings.has_magnified_ui,
  ),

  [GaugeFieldId.ArmisticeZone]: {
    ...describeFlag("Armistice Zone"),
    capabilityId: CapabilityId.Location,
    read: (state) =>
      state.capability_id === CapabilityId.Location
        ? state.value.is_armistice_zone
        : null,
  },
  [GaugeFieldId.Balance]: {
    ...describeNumber("UEC Balance", GaugeUnit.AlphaUec),
    capabilityId: CapabilityId.WalletBalance,
    // The game sends 0 while it does not know the balance
    read: (state) =>
      state.capability_id === CapabilityId.WalletBalance &&
      state.value.balance > 0
        ? state.value.balance
        : null,
  },
  [GaugeFieldId.FrameRate]: createDebugField(
    describeNumber("Frame Rate", GaugeUnit.FramesPerSecond),
    (debug) => debug.frames_per_second,
  ),
  [GaugeFieldId.ServerFrameRate]: createDebugField(
    describeNumber("Server Frame Rate", GaugeUnit.FramesPerSecond),
    (debug) => debug.server_frames_per_second,
  ),
  [GaugeFieldId.Ping]: createDebugField(
    describeNumber("Ping", GaugeUnit.Milliseconds),
    (debug) => debug.ping_milliseconds,
  ),
};

/**
 * The value of the field in its unit. Null without a value of its state, or
 * when the game does not give the field.
 */
export const readGaugeField = (
  fieldId: GaugeFieldId,
  state: StateValue | null,
): GaugeValue => (state === null ? null : GAUGE_FIELDS[fieldId].read(state));

/** The displays that can show the field, the default first */
export const getGaugeDisplays = (
  fieldId: GaugeFieldId,
): readonly GaugeDisplay[] => {
  const { kind, maximum } = GAUGE_FIELDS[fieldId];

  switch (kind) {
    case GaugeFieldKind.Number:
      return maximum === null
        ? [GaugeDisplay.Number]
        : [GaugeDisplay.Number, GaugeDisplay.Bar, GaugeDisplay.Ring];
    case GaugeFieldKind.Flag:
    case GaugeFieldKind.Annunciator:
      return [GaugeDisplay.Lamp];
    default:
      throw new Error(`Unknown gauge field kind: ${kind satisfies never}`);
  }
};
