import {
  CapabilityId,
  type StateCapabilityId,
} from "../remoteControlProgram/catalog.js";
import { GameAnnunciatorState } from "../remoteControlProgram/gameTelemetryEnums.js";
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

  ShipName = "ship_name",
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
  Text = "text",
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
  Text = "text",
}

/** Null: unknown. An unknown value is not 0 and not "off". */
export type GaugeValue = number | boolean | string | null;

export interface GaugeField {
  /** English, like the terms of the game */
  readonly name: string;
  readonly capabilityId: StateCapabilityId;
  /**
   * The path in the state, for example `vehicle.hull_health` (see
   * `STATE_FIELD_DEFINITIONS`). A value from more than one field has the path
   * of their common part.
   */
  readonly path: string;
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

const describeText = (name: string): GaugeFieldDescription => ({
  name,
  kind: GaugeFieldKind.Text,
  unit: null,
  maximum: null,
});

const toPercent = (ratio: number | null) =>
  ratio === null ? null : ratio * MAXIMUM_PERCENT;

const toStatPercent = ({ current, maximum }: StatValue) =>
  maximum > 0 ? toPercent(current / maximum) : null;

const createPlayerStatusField = (
  path: string,
  description: GaugeFieldDescription,
  read: PlayerStatusReader,
): GaugeField => ({
  ...description,
  path,
  capabilityId: CapabilityId.PlayerStatus,
  read: (state) =>
    state.capability_id === CapabilityId.PlayerStatus
      ? read(state.value)
      : null,
});

/** `path`: below `vitals` */
const createVitalsField = (
  path: string,
  description: GaugeFieldDescription,
  read: VitalsReader,
) =>
  createPlayerStatusField(`vitals.${path}`, description, ({ vitals }) =>
    vitals ? read(vitals) : null,
  );

/** `path`: below `vehicle` */
const createVehicleField = (
  path: string,
  description: GaugeFieldDescription,
  read: VehicleReader,
) =>
  createPlayerStatusField(`vehicle.${path}`, description, ({ vehicle }) =>
    vehicle ? read(vehicle) : null,
  );

const createPowerField = (
  name: string,
  system: keyof NonNullable<VehicleStatus["power"]>,
) =>
  createVehicleField(
    `power.${system}`,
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
    `flight_settings.${setting}.is_enabled`,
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
    `annunciators.${lamp}`,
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
  setting: keyof WeaponsStatus["settings"],
) =>
  createPlayerStatusField(
    `weapons.settings.${setting}`,
    describeFlag(name),
    ({ weapons }) => weapons?.settings[setting] ?? null,
  );

const createDebugField = (
  description: GaugeFieldDescription,
  field: keyof GameDebugInfo,
): GaugeField => ({
  ...description,
  path: `debug.${field}`,
  capabilityId: CapabilityId.GameSession,
  read: (state) =>
    state.capability_id === CapabilityId.GameSession
      ? (state.value.debug?.[field] ?? null)
      : null,
});

/**
 * The names and the units follow the field catalog of the official SDK
 * (`fields.toml` of `cig-oss/starcitizen-sdk`, tag `sc-5.0.4`)
 */
export const GAUGE_FIELDS: Readonly<Record<GaugeFieldId, GaugeField>> = {
  [GaugeFieldId.Health]: createVitalsField(
    "health",
    describePercent("Health"),
    ({ health }) => toStatPercent(health),
  ),
  [GaugeFieldId.Oxygen]: createVitalsField(
    "oxygen",
    describePercent("Blood Oxygen"),
    ({ oxygen }) => toStatPercent(oxygen),
  ),
  [GaugeFieldId.Hunger]: createVitalsField(
    "hunger",
    describePercent("Hunger"),
    ({ hunger }) => toStatPercent(hunger),
  ),
  [GaugeFieldId.Thirst]: createVitalsField(
    "thirst",
    describePercent("Thirst"),
    ({ thirst }) => toStatPercent(thirst),
  ),
  [GaugeFieldId.BodyTemperature]: createVitalsField(
    "body_temperature",
    describeNumber("Body Temperature", GaugeUnit.Celsius),
    (vitals) => vitals.body_temperature,
  ),
  [GaugeFieldId.HeartRate]: createVitalsField(
    "heart_rate",
    describeNumber("Heart Rate", GaugeUnit.BeatsPerMinute),
    (vitals) => vitals.heart_rate,
  ),
  [GaugeFieldId.Gravity]: createVitalsField(
    "gravity",
    describeNumber("Local Gravity", GaugeUnit.StandardGravity),
    (vitals) => vitals.gravity,
  ),
  [GaugeFieldId.Pressure]: createVitalsField(
    "pressure",
    describeNumber("Atmospheric Pressure", GaugeUnit.Hectopascals),
    (vitals) => vitals.pressure * HECTOPASCALS_PER_ATMOSPHERE,
  ),
  [GaugeFieldId.OutsideTemperature]: createVitalsField(
    "outside_temperature",
    describeNumber("External Temperature", GaugeUnit.Celsius),
    (vitals) => vitals.outside_temperature,
  ),
  // The official catalog gives no unit
  [GaugeFieldId.Radiation]: createVitalsField(
    "ambient_radiation_rate",
    describeNumber("Ambient Radiation", null),
    (vitals) => vitals.ambient_radiation_rate,
  ),
  [GaugeFieldId.BreathableAir]: createVitalsField(
    "has_breathable_air",
    describeFlag("Breathable Atmosphere"),
    (vitals) => vitals.has_breathable_air,
  ),
  [GaugeFieldId.CrimeStat]: createVitalsField(
    "crime_stat",
    describeNumber("CrimeStat", null, MAXIMUM_CRIME_STAT),
    (vitals) => vitals.crime_stat,
  ),

  [GaugeFieldId.ShipName]: createVehicleField(
    "name",
    describeText("Vehicle Name"),
    ({ name }) => name,
  ),
  [GaugeFieldId.Speed]: createVehicleField(
    "speed",
    describeNumber("Speed", GaugeUnit.MetersPerSecond),
    ({ speed }) => speed,
  ),
  [GaugeFieldId.VerticalSpeed]: createVehicleField(
    "vertical_speed",
    describeNumber("Vertical Speed", GaugeUnit.MetersPerSecond),
    (vehicle) => vehicle.vertical_speed,
  ),
  [GaugeFieldId.Heading]: createVehicleField(
    "heading",
    describeNumber("Heading", GaugeUnit.Degrees),
    ({ heading }) => heading,
  ),
  [GaugeFieldId.AltitudeAboveGround]: createVehicleField(
    "altitude_above_ground",
    describeNumber("Radar Altitude", GaugeUnit.Meters),
    (vehicle) => vehicle.altitude_above_ground,
  ),
  [GaugeFieldId.AltitudeAboveSeaLevel]: createVehicleField(
    "altitude_above_sea_level",
    describeNumber("Altitude", GaugeUnit.Meters),
    (vehicle) => vehicle.altitude_above_sea_level,
  ),
  [GaugeFieldId.AtmosphericDensity]: createVehicleField(
    "atmospheric_density",
    describeNumber("Atmospheric Density", GaugeUnit.KilogramsPerCubicMeter),
    (vehicle) => vehicle.atmospheric_density,
  ),
  [GaugeFieldId.GForce]: createVehicleField(
    "g_load",
    describeNumber("G-Force", GaugeUnit.StandardGravity),
    (vehicle) => vehicle.g_load,
  ),
  [GaugeFieldId.GForcePeak]: createVehicleField(
    "g_load_peak",
    describeNumber("Peak G-Force", GaugeUnit.StandardGravity),
    (vehicle) => vehicle.g_load_peak,
  ),
  [GaugeFieldId.HydrogenFuel]: createVehicleField(
    "hydrogen_fuel",
    describePercent("Hydrogen Fuel"),
    (vehicle) => toPercent(vehicle.hydrogen_fuel),
  ),
  [GaugeFieldId.QuantumFuel]: createVehicleField(
    "quantum_fuel",
    describePercent("Quantum Fuel"),
    (vehicle) => toPercent(vehicle.quantum_fuel),
  ),
  [GaugeFieldId.BoostOutput]: createVehicleField(
    "boost.output",
    describePercent("Boost Output"),
    ({ boost }) => toPercent(boost.output),
  ),
  [GaugeFieldId.BoostReserves]: createVehicleField(
    "boost.reserves",
    describePercent("Boost Reserves"),
    ({ boost }) => toPercent(boost.reserves),
  ),
  [GaugeFieldId.BoostEngaged]: createVehicleField(
    "boost.is_engaged",
    describeFlag("Boost Engaged"),
    ({ boost }) => boost.is_engaged,
  ),
  [GaugeFieldId.BoostCritical]: createVehicleField(
    "boost.is_critical",
    describeFlag("Boost Reserves Critical"),
    ({ boost }) => boost.is_critical,
  ),
  [GaugeFieldId.Hull]: createVehicleField(
    "hull_health",
    describePercent("Hull Health"),
    (vehicle) => toPercent(vehicle.hull_health),
  ),
  [GaugeFieldId.Shields]: createVehicleField(
    "shields.total",
    describePercent("Shield Level"),
    ({ shields }) => toPercent(shields?.total ?? null),
  ),
  [GaugeFieldId.Decoys]: createVehicleField(
    "countermeasures.decoys",
    describeNumber("Decoys", null),
    ({ countermeasures }) => countermeasures?.decoys ?? null,
  ),
  [GaugeFieldId.Noise]: createVehicleField(
    "countermeasures.noise",
    describeNumber("Noise", null),
    ({ countermeasures }) => countermeasures?.noise ?? null,
  ),
  [GaugeFieldId.Landed]: createVehicleField(
    "is_landed",
    describeFlag("Landed"),
    (vehicle) => vehicle.is_landed,
  ),
  [GaugeFieldId.Lights]: createVehicleField(
    "has_lights_on",
    describeFlag("Exterior Lights"),
    (vehicle) => vehicle.has_lights_on,
  ),
  [GaugeFieldId.LightAmplification]: createVehicleField(
    "flight_settings.has_light_amplification",
    describeFlag("Cockpit Light Amplification"),
    (vehicle) => vehicle.flight_settings.has_light_amplification,
  ),
  [GaugeFieldId.MasterModeSpooled]: createVehicleField(
    "master_mode.is_spooled",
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
    "flight_settings.coupled.is_enabled",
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
    "flight_settings.has_spacebrake_boost",
    describeFlag("Spacebrake Engages Boost"),
    (vehicle) => vehicle.flight_settings.has_spacebrake_boost,
  ),
  [GaugeFieldId.GSafeOffWhileBoosting]: createVehicleField(
    "flight_settings.has_g_safe_off_while_boosting",
    describeFlag("G-Safe Disabled By Boost"),
    (vehicle) => vehicle.flight_settings.has_g_safe_off_while_boosting,
  ),
  [GaugeFieldId.AdvancedHudScm]: createVehicleField(
    "flight_settings.has_advanced_hud_scm",
    describeFlag("Advanced HUD (SCM)"),
    (vehicle) => vehicle.flight_settings.has_advanced_hud_scm,
  ),
  [GaugeFieldId.AdvancedHudNav]: createVehicleField(
    "flight_settings.has_advanced_hud_nav",
    describeFlag("Advanced HUD (NAV)"),
    (vehicle) => vehicle.flight_settings.has_advanced_hud_nav,
  ),
  [GaugeFieldId.AdvancedHudLabels]: createVehicleField(
    "flight_settings.has_advanced_hud_labels",
    describeFlag("Advanced HUD Labels"),
    (vehicle) => vehicle.flight_settings.has_advanced_hud_labels,
  ),
  [GaugeFieldId.CoursePrediction]: createVehicleField(
    "flight_settings.has_course_prediction",
    describeFlag("Course Prediction"),
    (vehicle) => vehicle.flight_settings.has_course_prediction,
  ),

  [GaugeFieldId.QuantumSpool]: createVehicleField(
    "quantum_travel.spool",
    describePercent("Quantum Spool"),
    (vehicle) => toPercent(vehicle.quantum_travel?.spool ?? null),
  ),
  [GaugeFieldId.QuantumCalibration]: createVehicleField(
    "quantum_travel.calibration",
    describePercent("Quantum Calibration"),
    (vehicle) => toPercent(vehicle.quantum_travel?.calibration ?? null),
  ),
  [GaugeFieldId.QuantumTimeToArrival]: createVehicleField(
    "quantum_travel.time_to_arrival_seconds",
    describeNumber("Quantum Arrival In", GaugeUnit.Seconds),
    (vehicle) => vehicle.quantum_travel?.time_to_arrival_seconds ?? null,
  ),
  [GaugeFieldId.QuantumDistance]: createVehicleField(
    "quantum_travel.distance_meters",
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
  [GaugeFieldId.FreeGimbals]: createPlayerStatusField(
    "weapons.settings.is_gimbal_locked",
    describeFlag("Weapon Gimbals"),
    ({ weapons }) => (weapons ? !weapons.settings.is_gimbal_locked : null),
  ),
  [GaugeFieldId.StaggeredFire]: createWeaponSettingField(
    "Staggered Fire",
    "has_staggered_fire",
  ),
  [GaugeFieldId.PrecisionLines]: createWeaponSettingField(
    "Precision Aiming Lines",
    "has_precision_lines",
  ),
  [GaugeFieldId.SinglePip]: createWeaponSettingField(
    "Single Pip Mode",
    "has_pip_single",
  ),
  [GaugeFieldId.LagPips]: createWeaponSettingField("Lag Pips", "has_pip_lag"),
  [GaugeFieldId.FadingPips]: createWeaponSettingField(
    "Fading Pips",
    "has_pip_fade",
  ),
  [GaugeFieldId.MagnifiedWeaponUi]: createWeaponSettingField(
    "Magnified Weapon UI",
    "has_magnified_ui",
  ),

  [GaugeFieldId.ArmisticeZone]: {
    ...describeFlag("Armistice Zone"),
    capabilityId: CapabilityId.Location,
    path: "is_armistice_zone",
    read: (state) =>
      state.capability_id === CapabilityId.Location
        ? state.value.is_armistice_zone
        : null,
  },
  [GaugeFieldId.Balance]: {
    ...describeNumber("UEC Balance", GaugeUnit.AlphaUec),
    capabilityId: CapabilityId.WalletBalance,
    path: "balance",
    // The game sends 0 while it does not know the balance
    read: (state) =>
      state.capability_id === CapabilityId.WalletBalance &&
      state.value.balance > 0
        ? state.value.balance
        : null,
  },
  [GaugeFieldId.FrameRate]: createDebugField(
    describeNumber("Frame Rate", GaugeUnit.FramesPerSecond),
    "frames_per_second",
  ),
  [GaugeFieldId.ServerFrameRate]: createDebugField(
    describeNumber("Server Frame Rate", GaugeUnit.FramesPerSecond),
    "server_frames_per_second",
  ),
  [GaugeFieldId.Ping]: createDebugField(
    describeNumber("Ping", GaugeUnit.Milliseconds),
    "ping_milliseconds",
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
    case GaugeFieldKind.Text:
      return [GaugeDisplay.Text];
    default:
      throw new Error(`Unknown gauge field kind: ${kind satisfies never}`);
  }
};
