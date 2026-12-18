import { CapabilityId } from "./catalog.js";
import {
  GameCountermeasureType,
  GameCrewRole,
  TELEMETRY_STREAM_RESPONSE,
} from "./gameTelemetryDefinitions.js";
import {
  checkStatePart,
  TrackedContractInFrame,
  type DerivedStateValues,
  type GrpcFrameFieldLabel,
  type GrpcFrameMapping,
  type RefusedStateField,
} from "./grpcFrameMapping.js";
import {
  decodeProtobufMessage,
  type DecodedProtobufMessage,
} from "./protobufWireFormat.js";
import {
  gameDebugInfoSchema,
  gameNamedIdSchema,
  LIFE_EVENT_TYPES,
  playerVitalsSchema,
  trackedContractSchema,
  vehicleStatusSchema,
  weaponsStatusSchema,
  type GameDebugInfo,
  type GameNamedId,
  type GameSessionValue,
  type LocationValue,
  type PlayerVitals,
  type StateValue,
  type StatValue,
  type TrackedContract,
  type VehicleStatus,
  type WeaponsStatus,
} from "./stateValues.js";

/**
 * Mapping version 3: the frames of `TelemetryStream` of Star Citizen 5.0 to
 * `player_status` version 3, `wallet_balance` version 1, `location` version
 * 1 and `game_session` version 1 (decision 69). It reads the frames with the
 * official definitions (`gameTelemetryDefinitions.ts`), whose comments tell
 * the meaning and the units of the fields. The shared test data of the gRPC
 * frames (`remote-control-program-fixtures/grpc-frames/cases-5.0.json`)
 * contains the expected values.
 */

type Frame = DecodedProtobufMessage<typeof TELEMETRY_STREAM_RESPONSE>;
type ActorFrame = NonNullable<Frame["actor"]>;
type ActorVitals = NonNullable<ActorFrame["vitals"]>;
type ActorState = NonNullable<ActorFrame["state"]>;
type ActorLocation = NonNullable<ActorState["location"]>;
type ActorContract = NonNullable<ActorState["tracked_contract"]>;
type ContractDetails = NonNullable<ActorContract["details"]>;
type VehicleState = NonNullable<NonNullable<Frame["vehicle"]>["state"]>;
type VehicleFlight = NonNullable<VehicleState["flight"]>;
type FlightSettings = NonNullable<VehicleFlight["settings"]>;
type Availability = FlightSettings["ifcs_coupled"];
type WeaponsFrame = NonNullable<Frame["weapons"]>;
type GameFrame = NonNullable<Frame["game"]>;
type GameDebugInfoFrame = NonNullable<GameFrame["debug"]>;
type LocationName = NonNullable<ActorLocation["jurisdiction"]>;
type Gauge = NonNullable<ActorVitals["health"]>;

const label = (
  capabilityId: GrpcFrameFieldLabel["capabilityId"],
  path: string,
): GrpcFrameFieldLabel => ({ capabilityId, path });

const playerStatus = (path: string) => label(CapabilityId.PlayerStatus, path);

/** The labels of the message of a flight setting and of its two flags */
const createAvailabilityLabels = (officialName: string, name: string) => {
  const fieldName = `vehicle.state.flight.settings.${officialName}`;
  const path = `vehicle.flight_settings.${name}`;
  return {
    [fieldName]: playerStatus(path),
    [`${fieldName}.enabled`]: playerStatus(`${path}.is_enabled`),
    [`${fieldName}.active`]: playerStatus(`${path}.is_active`),
  };
};

/**
 * The place of each field in the values of the states, by the official name
 * of the field. The two power flags of the shields give one value. The type
 * of a countermeasure tells whether its amount is `decoys` or `noise`. An
 * empty message of flags (for example a flight setting) gives flags that are
 * off.
 */
const FIELD_LABELS: Readonly<Record<string, GrpcFrameFieldLabel>> = {
  "actor.vitals.health.current": playerStatus("vitals.health.current"),
  "actor.vitals.health.max": playerStatus("vitals.health.maximum"),
  "actor.vitals.oxygen.current": playerStatus("vitals.oxygen.current"),
  "actor.vitals.oxygen.max": playerStatus("vitals.oxygen.maximum"),
  "actor.vitals.hunger.current": playerStatus("vitals.hunger.current"),
  "actor.vitals.hunger.max": playerStatus("vitals.hunger.maximum"),
  "actor.vitals.thirst.current": playerStatus("vitals.thirst.current"),
  "actor.vitals.thirst.max": playerStatus("vitals.thirst.maximum"),
  "actor.vitals.body_temperature.current": playerStatus(
    "vitals.body_temperature",
  ),
  "actor.vitals.heart_rate": playerStatus("vitals.heart_rate"),
  "actor.vitals.gravity": playerStatus("vitals.gravity"),
  "actor.vitals.pressure": playerStatus("vitals.pressure"),
  "actor.vitals.intoxication_level": playerStatus("vitals.intoxication_level"),
  "actor.state.locomotion": playerStatus("vitals.locomotion"),
  "actor.state.crew_role": playerStatus("vitals.crew_role"),
  "actor.state.seat_name": playerStatus("vitals.seat_name"),
  "actor.state.operator_mode": playerStatus("vitals.operator_mode"),
  "actor.state.crime_stat": playerStatus("vitals.crime_stat"),
  "actor.state.player_name": playerStatus("vitals.player_name"),
  "actor.environment.external_temperature": playerStatus(
    "vitals.outside_temperature",
  ),
  "actor.environment.ambient_radiation_rate": playerStatus(
    "vitals.ambient_radiation_rate",
  ),
  "actor.environment.breathable_atmosphere": playerStatus(
    "vitals.has_breathable_air",
  ),
  "actor.state.tracked_contract.details.contract_id": playerStatus(
    "tracked_contract.id",
  ),
  "actor.state.tracked_contract.details.title": playerStatus(
    "tracked_contract.title",
  ),
  "actor.state.tracked_contract.details.giver_name": playerStatus(
    "tracked_contract.giver",
  ),
  "actor.state.tracked_contract.details.current_objective.text": playerStatus(
    "tracked_contract.objective",
  ),
  "actor.state.tracked_contract.details.objectives_completed": playerStatus(
    "tracked_contract.objectives_completed",
  ),
  "actor.state.tracked_contract.details.objectives_total": playerStatus(
    "tracked_contract.objectives_total",
  ),
  "actor.state.tracked_contract.details.ends_at_unix_ms": playerStatus(
    "tracked_contract.ends_at",
  ),
  "vehicle.state.name": playerStatus("vehicle.name"),
  "vehicle.state.class_name": playerStatus("vehicle.class_name"),
  "vehicle.state.manufacturer": playerStatus("vehicle.manufacturer"),
  "vehicle.state.type": playerStatus("vehicle.type"),
  "vehicle.state.lights_enabled": playerStatus("vehicle.has_lights_on"),
  "vehicle.state.doors.open_state": playerStatus("vehicle.doors.open_state"),
  "vehicle.state.doors.lock_state": playerStatus("vehicle.doors.lock_state"),
  "vehicle.state.annunciators.pwr": playerStatus("vehicle.annunciators.power"),
  "vehicle.state.annunciators.wpn": playerStatus(
    "vehicle.annunciators.weapons",
  ),
  "vehicle.state.annunciators.thr": playerStatus(
    "vehicle.annunciators.thrusters",
  ),
  "vehicle.state.annunciators.shld": playerStatus(
    "vehicle.annunciators.shields",
  ),
  "vehicle.state.annunciators.cool": playerStatus(
    "vehicle.annunciators.coolers",
  ),
  "vehicle.state.annunciators.qdrv": playerStatus(
    "vehicle.annunciators.quantum_drive",
  ),
  "vehicle.state.annunciators.radr": playerStatus("vehicle.annunciators.radar"),
  "vehicle.state.annunciators.prox": playerStatus(
    "vehicle.annunciators.proximity",
  ),
  "vehicle.state.annunciators.hit": playerStatus("vehicle.annunciators.hit"),
  "vehicle.state.annunciators.misl": playerStatus(
    "vehicle.annunciators.missile",
  ),
  "vehicle.state.flight.state.is_landed": playerStatus("vehicle.is_landed"),
  "vehicle.state.flight.state.gear": playerStatus("vehicle.landing_gear"),
  "vehicle.state.flight.state.vtol": playerStatus("vehicle.vtol"),
  "vehicle.state.flight.state.transformation": playerStatus(
    "vehicle.transformation",
  ),
  ...createAvailabilityLabels("ifcs_coupled", "coupled"),
  ...createAvailabilityLabels("ifcs_esp", "esp"),
  ...createAvailabilityLabels(
    "ifcs_gravity_compensation",
    "gravity_compensation",
  ),
  ...createAvailabilityLabels("ifcs_g_safe", "g_safe"),
  ...createAvailabilityLabels("ifcs_cruise_mode", "cruise_control"),
  ...createAvailabilityLabels("ifcs_speed_limiter", "speed_limiter"),
  ...createAvailabilityLabels("ifcs_proximity_assist", "proximity_assist"),
  ...createAvailabilityLabels(
    "ifcs_proximity_assist_landing",
    "landing_proximity_assist",
  ),
  ...createAvailabilityLabels("ifcs_stability", "stability_assist"),
  ...createAvailabilityLabels("ifcs_core", "ifcs_core"),
  ...createAvailabilityLabels("ifcs_wind_compensation", "wind_compensation"),
  ...createAvailabilityLabels("ifcs_command_behaviour", "command_behaviour"),
  "vehicle.state.flight.settings.ifcs_spacebreak_enables_boost": playerStatus(
    "vehicle.flight_settings.has_spacebrake_boost",
  ),
  "vehicle.state.flight.settings.ifcs_g_safe_disabled_by_boost": playerStatus(
    "vehicle.flight_settings.has_g_safe_off_while_boosting",
  ),
  "vehicle.state.flight.settings.advanced_hud_enabled_scm": playerStatus(
    "vehicle.flight_settings.has_advanced_hud_scm",
  ),
  "vehicle.state.flight.settings.advanced_hud_enabled_nav": playerStatus(
    "vehicle.flight_settings.has_advanced_hud_nav",
  ),
  "vehicle.state.flight.settings.advanced_hud_labels": playerStatus(
    "vehicle.flight_settings.has_advanced_hud_labels",
  ),
  "vehicle.state.flight.settings.course_prediction": playerStatus(
    "vehicle.flight_settings.has_course_prediction",
  ),
  "vehicle.state.flight.settings.flight_light_amplification": playerStatus(
    "vehicle.flight_settings.has_light_amplification",
  ),
  "vehicle.state.flight.instruments.speed": playerStatus("vehicle.speed"),
  "vehicle.state.flight.instruments.hydrogen_fuel": playerStatus(
    "vehicle.hydrogen_fuel",
  ),
  "vehicle.state.flight.instruments.quantum_fuel": playerStatus(
    "vehicle.quantum_fuel",
  ),
  "vehicle.state.flight.instruments.g_meter.current":
    playerStatus("vehicle.g_load"),
  "vehicle.state.flight.instruments.g_meter.max": playerStatus(
    "vehicle.g_load_peak",
  ),
  "vehicle.state.flight.instruments.boost": playerStatus("vehicle.boost"),
  "vehicle.state.flight.instruments.boost.engaged": playerStatus(
    "vehicle.boost.is_engaged",
  ),
  "vehicle.state.flight.instruments.boost.output": playerStatus(
    "vehicle.boost.output",
  ),
  "vehicle.state.flight.instruments.boost.reserves": playerStatus(
    "vehicle.boost.reserves",
  ),
  "vehicle.state.flight.instruments.boost.critical": playerStatus(
    "vehicle.boost.is_critical",
  ),
  "vehicle.state.flight.instruments.altitude": playerStatus(
    "vehicle.altitude_above_sea_level",
  ),
  "vehicle.state.flight.instruments.radar_altitude": playerStatus(
    "vehicle.altitude_above_ground",
  ),
  "vehicle.state.flight.instruments.vertical_speed_indicator": playerStatus(
    "vehicle.vertical_speed",
  ),
  "vehicle.state.flight.instruments.atmospheric_density": playerStatus(
    "vehicle.atmospheric_density",
  ),
  "vehicle.state.flight.instruments.heading": playerStatus("vehicle.heading"),
  "vehicle.state.power": playerStatus("vehicle.power"),
  "vehicle.state.power.powerplants": playerStatus("vehicle.power.main"),
  "vehicle.state.power.engines": playerStatus("vehicle.power.thrusters"),
  "vehicle.state.power.weapons": playerStatus("vehicle.power.weapons"),
  "vehicle.state.power.coolers": playerStatus("vehicle.power.coolers"),
  "vehicle.state.power.life_support": playerStatus(
    "vehicle.power.life_support",
  ),
  "vehicle.state.power.gravity_generators": playerStatus(
    "vehicle.power.gravity_generators",
  ),
  "vehicle.state.power.sensors": playerStatus("vehicle.power.sensors"),
  "vehicle.state.power.shield_generators": playerStatus(
    "vehicle.power.shields",
  ),
  "vehicle.state.power.shield_emitters": playerStatus("vehicle.power.shields"),
  "vehicle.state.shields.level": playerStatus("vehicle.shields.total"),
  "vehicle.state.shields.faces": playerStatus("vehicle.shields.faces"),
  "vehicle.state.health": playerStatus("vehicle.hull_health"),
  "vehicle.state.master_mode.mode": playerStatus("vehicle.master_mode.mode"),
  "vehicle.state.master_mode.spooled": playerStatus(
    "vehicle.master_mode.is_spooled",
  ),
  "vehicle.state.quantum_travel.state": playerStatus(
    "vehicle.quantum_travel.state",
  ),
  "vehicle.state.quantum_travel.spool_ratio": playerStatus(
    "vehicle.quantum_travel.spool",
  ),
  "vehicle.state.quantum_travel.calibration_ratio": playerStatus(
    "vehicle.quantum_travel.calibration",
  ),
  "vehicle.state.quantum_travel.destination.id": playerStatus(
    "vehicle.quantum_travel.destination.id",
  ),
  "vehicle.state.quantum_travel.destination.display_name": playerStatus(
    "vehicle.quantum_travel.destination.name",
  ),
  "vehicle.state.quantum_travel.eta_seconds": playerStatus(
    "vehicle.quantum_travel.time_to_arrival_seconds",
  ),
  "vehicle.state.quantum_travel.remaining_distance_m": playerStatus(
    "vehicle.quantum_travel.distance_meters",
  ),
  "weapons.settings": playerStatus("weapons.settings"),
  "weapons.settings.fallback_convergence_distance": playerStatus(
    "weapons.settings.has_fallback_convergence_distance",
  ),
  "weapons.settings.magnified_ui": playerStatus(
    "weapons.settings.has_magnified_ui",
  ),
  "weapons.settings.precision_lines": playerStatus(
    "weapons.settings.has_precision_lines",
  ),
  "weapons.settings.staggered_fire": playerStatus(
    "weapons.settings.has_staggered_fire",
  ),
  "weapons.settings.use_lag_pips": playerStatus("weapons.settings.has_pip_lag"),
  "weapons.settings.use_single_pips": playerStatus(
    "weapons.settings.has_pip_single",
  ),
  "weapons.settings.use_fading_pips": playerStatus(
    "weapons.settings.has_pip_fade",
  ),
  "weapons.settings.gimbals_locked": playerStatus(
    "weapons.settings.is_gimbal_locked",
  ),
  "weapons.preset_index": playerStatus("weapons.preset_index"),
  "weapons.preset_name": playerStatus("weapons.preset_name"),
  "weapons.weapons.name": playerStatus("weapons.weapons[].name"),
  "weapons.weapons.is_powered": playerStatus("weapons.weapons[].is_powered"),
  "weapons.weapons.ready_to_fire": playerStatus("weapons.weapons[].is_ready"),
  "weapons.weapons.contained_in_preset": playerStatus(
    "weapons.weapons[].is_in_preset",
  ),
  "weapons.countermeasures.type": playerStatus("vehicle.countermeasures"),
  "weapons.countermeasures.amount": playerStatus("vehicle.countermeasures"),
  "actor.state.uec_balance": label(CapabilityId.WalletBalance, "balance"),
  "actor.state.location.hierarchy.id": label(
    CapabilityId.Location,
    "locations[].id",
  ),
  "actor.state.location.hierarchy.display_name": label(
    CapabilityId.Location,
    "locations[].name",
  ),
  "actor.state.location.jurisdiction.id": label(
    CapabilityId.Location,
    "jurisdiction.id",
  ),
  "actor.state.location.jurisdiction.display_name": label(
    CapabilityId.Location,
    "jurisdiction.name",
  ),
  "actor.state.location.armistice_zone": label(
    CapabilityId.Location,
    "is_armistice_zone",
  ),
  "game.state": label(CapabilityId.GameSession, "state"),
  "game.game_mode": label(CapabilityId.GameSession, "game_mode"),
  "game.debug.fps": label(CapabilityId.GameSession, "debug.frames_per_second"),
  "game.debug.frame_time_ms": label(
    CapabilityId.GameSession,
    "debug.frame_time_milliseconds",
  ),
  "game.debug.vram.used_mb": label(
    CapabilityId.GameSession,
    "debug.video_memory_used",
  ),
  "game.debug.vram.budget_mb": label(
    CapabilityId.GameSession,
    "debug.video_memory_budget",
  ),
  "game.debug.network.ping_ms": label(
    CapabilityId.GameSession,
    "debug.ping_milliseconds",
  ),
  "game.debug.server.fps": label(
    CapabilityId.GameSession,
    "debug.server_frames_per_second",
  ),
  "game.debug.universe_time_unix_ms": label(
    CapabilityId.GameSession,
    "debug.universe_time",
  ),
  "game.debug.shard_id": label(CapabilityId.GameSession, "debug.shard"),
};

/**
 * The game gives an altitude from this absolute value (in space the largest
 * float value), or a value that is not finite, when it has no altitude (the
 * rule of the SDK of the game). The comparison uses the limit as a 32-bit
 * float, like the values of the frame.
 */
const NO_ALTITUDE = Math.fround(1_000_000);

/** An absent text of proto3 is empty */
const toNullableText = (text: string | null) =>
  text === null || text === "" ? null : text;

const toAltitude = (altitude: number | null) =>
  altitude === null ||
  !Number.isFinite(altitude) ||
  Math.abs(altitude) >= NO_ALTITUDE
    ? null
    : altitude;

const toFiniteNumber = (value: number) =>
  Number.isFinite(value) ? value : null;

const mapStat = (gauge: Gauge | null): StatValue => ({
  current: gauge?.current ?? 0,
  maximum: gauge?.max ?? 0,
});

const mapLocationName = (locationName: LocationName): GameNamedId => ({
  id: locationName.id,
  name: locationName.display_name,
});

const mapPlayerVitals = (
  actor: ActorFrame,
  vitals: ActorVitals,
): PlayerVitals => {
  const state = actor.state;
  const environment = actor.environment;

  return {
    health: mapStat(vitals.health),
    oxygen: mapStat(vitals.oxygen),
    hunger: mapStat(vitals.hunger),
    thirst: mapStat(vitals.thirst),
    body_temperature: vitals.body_temperature?.current ?? 0,
    heart_rate: vitals.heart_rate,
    gravity: vitals.gravity,
    pressure: vitals.pressure,
    intoxication_level: vitals.intoxication_level,
    locomotion: state?.locomotion ?? 0,
    crew_role: state?.crew_role ?? 0,
    seat_name: toNullableText(state?.seat_name ?? null),
    outside_temperature: environment?.external_temperature ?? 0,
    has_breathable_air: environment?.breathable_atmosphere ?? false,
    ambient_radiation_rate: environment?.ambient_radiation_rate ?? 0,
    player_name: toNullableText(state?.player_name ?? null),
    operator_mode: state?.operator_mode ?? null,
    crime_stat: state?.crime_stat ?? 0,
  };
};

/**
 * Only the pilot seat has the counts. In a different seat, the game gives
 * the types without an amount, which is the same as 0: thus no counts.
 */
const mapCountermeasures = (weapons: WeaponsFrame | null, crewRole: number) => {
  if (crewRole !== GameCrewRole.Pilot || weapons === null) return null;

  const counts = { decoys: 0, noise: 0 };
  for (const countermeasure of weapons.countermeasures) {
    if (countermeasure.type === GameCountermeasureType.Decoy)
      counts.decoys = countermeasure.amount;
    else if (countermeasure.type === GameCountermeasureType.Noise)
      counts.noise = countermeasure.amount;
  }
  return counts;
};

/** An absent message of a flight setting has both flags off */
const mapAvailability = (availability: Availability | null) => ({
  is_enabled: availability?.enabled ?? false,
  is_active: availability?.active ?? false,
});

const mapFlightSettings = (
  settings: FlightSettings | null,
): VehicleStatus["flight_settings"] => ({
  coupled: mapAvailability(settings?.ifcs_coupled ?? null),
  esp: mapAvailability(settings?.ifcs_esp ?? null),
  gravity_compensation: mapAvailability(
    settings?.ifcs_gravity_compensation ?? null,
  ),
  g_safe: mapAvailability(settings?.ifcs_g_safe ?? null),
  cruise_control: mapAvailability(settings?.ifcs_cruise_mode ?? null),
  speed_limiter: mapAvailability(settings?.ifcs_speed_limiter ?? null),
  proximity_assist: mapAvailability(settings?.ifcs_proximity_assist ?? null),
  landing_proximity_assist: mapAvailability(
    settings?.ifcs_proximity_assist_landing ?? null,
  ),
  stability_assist: mapAvailability(settings?.ifcs_stability ?? null),
  ifcs_core: mapAvailability(settings?.ifcs_core ?? null),
  wind_compensation: mapAvailability(settings?.ifcs_wind_compensation ?? null),
  command_behaviour: mapAvailability(settings?.ifcs_command_behaviour ?? null),
  has_spacebrake_boost: settings?.ifcs_spacebreak_enables_boost ?? false,
  has_g_safe_off_while_boosting:
    settings?.ifcs_g_safe_disabled_by_boost ?? false,
  has_advanced_hud_scm: settings?.advanced_hud_enabled_scm ?? false,
  has_advanced_hud_nav: settings?.advanced_hud_enabled_nav ?? false,
  has_advanced_hud_labels: settings?.advanced_hud_labels ?? false,
  has_course_prediction: settings?.course_prediction ?? false,
  has_light_amplification: settings?.flight_light_amplification ?? false,
});

const mapQuantumTravel = (
  quantumTravel: NonNullable<VehicleState["quantum_travel"]>,
): NonNullable<VehicleStatus["quantum_travel"]> => ({
  state: quantumTravel.state,
  spool: quantumTravel.spool_ratio,
  calibration: quantumTravel.calibration_ratio,
  destination:
    quantumTravel.destination === null
      ? null
      : mapLocationName(quantumTravel.destination),
  time_to_arrival_seconds: quantumTravel.eta_seconds,
  distance_meters: quantumTravel.remaining_distance_m,
});

/**
 * Without power of the thrusters, the game gives no hydrogen fuel. Proto3
 * reads the absent field as 0, thus 0 is an empty tank only with power.
 */
const mapHydrogenFuel = (
  instruments: VehicleFlight["instruments"],
  power: VehicleState["power"],
) => {
  const hydrogenFuel = instruments?.hydrogen_fuel ?? 0;
  return hydrogenFuel === 0 && !power?.engines ? null : hydrogenFuel;
};

const mapVehicle = (
  vehicle: VehicleState,
  weapons: WeaponsFrame | null,
  crewRole: number,
): VehicleStatus => {
  const flightState = vehicle.flight?.state ?? null;
  const instruments = vehicle.flight?.instruments ?? null;
  const boost = instruments?.boost ?? null;
  const power = vehicle.power;

  return {
    name: vehicle.name,
    class_name: vehicle.class_name,
    manufacturer: toNullableText(vehicle.manufacturer),
    type: vehicle.type,
    speed: instruments?.speed ?? 0,
    vertical_speed: toFiniteNumber(instruments?.vertical_speed_indicator ?? 0),
    heading: instruments?.heading ?? 0,
    hydrogen_fuel: mapHydrogenFuel(instruments, power),
    quantum_fuel: instruments?.quantum_fuel ?? null,
    boost: {
      is_engaged: boost?.engaged ?? false,
      output: boost?.output ?? 0,
      reserves: boost?.reserves ?? 0,
      is_critical: boost?.critical ?? false,
    },
    g_load: instruments?.g_meter?.current ?? null,
    g_load_peak: instruments?.g_meter?.max ?? null,
    altitude_above_ground: toAltitude(instruments?.radar_altitude ?? null),
    altitude_above_sea_level: toAltitude(instruments?.altitude ?? null),
    atmospheric_density: instruments?.atmospheric_density ?? 0,
    countermeasures: mapCountermeasures(weapons, crewRole),
    power:
      power === null
        ? null
        : {
            main: power.powerplants,
            thrusters: power.engines,
            weapons: power.weapons,
            shields: power.shield_generators && power.shield_emitters,
            coolers: power.coolers,
            life_support: power.life_support,
            gravity_generators: power.gravity_generators,
            sensors: power.sensors,
          },
    has_lights_on: vehicle.lights_enabled,
    is_landed: flightState?.is_landed ?? false,
    landing_gear: flightState?.gear ?? null,
    vtol: flightState?.vtol ?? null,
    transformation: flightState?.transformation ?? null,
    doors:
      vehicle.doors === null
        ? null
        : {
            open_state: vehicle.doors.open_state,
            lock_state: vehicle.doors.lock_state,
          },
    annunciators:
      vehicle.annunciators === null
        ? null
        : {
            power: vehicle.annunciators.pwr,
            weapons: vehicle.annunciators.wpn,
            thrusters: vehicle.annunciators.thr,
            shields: vehicle.annunciators.shld,
            coolers: vehicle.annunciators.cool,
            quantum_drive: vehicle.annunciators.qdrv,
            radar: vehicle.annunciators.radr,
            proximity: vehicle.annunciators.prox,
            hit: vehicle.annunciators.hit,
            missile: vehicle.annunciators.misl,
          },
    master_mode:
      vehicle.master_mode === null
        ? null
        : {
            mode: vehicle.master_mode.mode,
            is_spooled: vehicle.master_mode.spooled,
          },
    shields:
      vehicle.shields === null
        ? null
        : { total: vehicle.shields.level, faces: vehicle.shields.faces },
    hull_health: vehicle.health,
    flight_settings: mapFlightSettings(vehicle.flight?.settings ?? null),
    quantum_travel:
      vehicle.quantum_travel === null
        ? null
        : mapQuantumTravel(vehicle.quantum_travel),
  };
};

const mapWeapons = (weapons: WeaponsFrame): WeaponsStatus => {
  const settings = weapons.settings;

  return {
    settings: {
      is_gimbal_locked: settings?.gimbals_locked ?? false,
      has_staggered_fire: settings?.staggered_fire ?? false,
      has_pip_lag: settings?.use_lag_pips ?? false,
      has_pip_single: settings?.use_single_pips ?? false,
      has_pip_fade: settings?.use_fading_pips ?? false,
      has_precision_lines: settings?.precision_lines ?? false,
      has_magnified_ui: settings?.magnified_ui ?? false,
      has_fallback_convergence_distance:
        settings?.fallback_convergence_distance ?? false,
    },
    preset_index: weapons.preset_index,
    preset_name: toNullableText(weapons.preset_name),
    weapons: weapons.weapons.map((weapon) => ({
      name: weapon.name,
      is_powered: weapon.is_powered,
      is_ready: weapon.ready_to_fire,
      is_in_preset: weapon.contained_in_preset,
    })),
  };
};

const mapContractDetails = (details: ContractDetails): TrackedContract => ({
  id: toNullableText(details.contract_id),
  title: details.title,
  giver: toNullableText(details.giver_name),
  objective: toNullableText(details.current_objective?.text ?? null),
  objectives_completed: details.objectives_completed,
  objectives_total: details.objectives_total,
  // The schema refuses a time above `Number.MAX_SAFE_INTEGER`
  ends_at:
    details.ends_at_unix_ms === null ? null : Number(details.ends_at_unix_ms),
});

/**
 * A tracked contract has a revision above 0. The game sends the details once
 * for each revision.
 */
const getTrackedContractInFrame = (contract: ActorContract | null) => {
  if (contract === null || contract.revision === 0)
    return TrackedContractInFrame.None;
  return contract.details === null
    ? TrackedContractInFrame.WithoutDetails
    : TrackedContractInFrame.Details;
};

const mapLocation = (
  location: ActorLocation,
  refusedFields: RefusedStateField[],
): LocationValue => ({
  locations: location.hierarchy.map(mapLocationName),
  jurisdiction:
    location.jurisdiction === null
      ? null
      : checkStatePart(
          gameNamedIdSchema,
          mapLocationName(location.jurisdiction),
          CapabilityId.Location,
          ["value", "jurisdiction"],
          refusedFields,
        ),
  is_armistice_zone: location.armistice_zone,
});

const mapDebugInfo = (debugInfo: GameDebugInfoFrame): GameDebugInfo => ({
  frames_per_second: debugInfo.fps,
  frame_time_milliseconds: debugInfo.frame_time_ms,
  video_memory_used: debugInfo.vram?.used_mb ?? 0,
  video_memory_budget: debugInfo.vram?.budget_mb ?? 0,
  ping_milliseconds: debugInfo.network?.ping_ms ?? 0,
  server_frames_per_second: debugInfo.server?.fps ?? 0,
  // The schema refuses a time above `Number.MAX_SAFE_INTEGER`
  universe_time: Number(debugInfo.universe_time_unix_ms),
  shard: toNullableText(debugInfo.shard_id),
});

const mapGameSession = (
  game: GameFrame,
  refusedFields: RefusedStateField[],
): GameSessionValue => ({
  state: game.state,
  game_mode: toNullableText(game.game_mode),
  debug:
    game.debug === null
      ? null
      : checkStatePart(
          gameDebugInfoSchema,
          mapDebugInfo(game.debug),
          CapabilityId.GameSession,
          ["value", "debug"],
          refusedFields,
        ),
});

/** The last life event of the events of the frame */
const findLifeEvent = (events: Frame["events"]) =>
  events?.events.findLast(({ type }) => LIFE_EVENT_TYPES.includes(type))
    ?.type ?? null;

/**
 * The values of one frame:
 *
 * - Without the part of the actor (for example in the main menu): no
 *   `player_status`, no `wallet_balance` and no `location`.
 * - Without the vitals, or with a maximum health of 0: `vitals` is null.
 * - Without the state of the actor, or with a balance of 0: no
 *   `wallet_balance`. The game gives 0 while it does not know the balance
 *   (the rule of the SDK of the game).
 * - Without the location of the state, or with an empty hierarchy (the
 *   game does not know the location yet): no `location`.
 * - Without the part of the game: no `game_session`.
 * - `last_life_event` is always null: the relay fills it in (see
 *   `DerivedStateValues.lifeEvent`).
 *
 * A field of a part (`vitals`, `vehicle`, `weapons` and `tracked_contract`
 * of `player_status`, `jurisdiction` of `location` and `debug` of
 * `game_session`) outside of its schema makes only its part null. The other
 * parts stay.
 */
const deriveStateValues = (frame: Uint8Array): DerivedStateValues => {
  const { vehicle, weapons, events, actor, game } = decodeProtobufMessage(
    TELEMETRY_STREAM_RESPONSE,
    frame,
  );

  const refusedFields: RefusedStateField[] = [];
  const values: StateValue[] = [];
  let trackedContract = TrackedContractInFrame.None;

  if (actor !== null) {
    const vitals =
      actor.vitals !== null && (actor.vitals.health?.max ?? 0) > 0
        ? actor.vitals
        : null;
    const crewRole = actor.state?.crew_role ?? 0;
    const contract = actor.state?.tracked_contract ?? null;
    trackedContract = getTrackedContractInFrame(contract);
    const vehicleState = vehicle?.state ?? null;

    values.push({
      capability_id: CapabilityId.PlayerStatus,
      capability_version: 3,
      value: {
        vitals:
          vitals === null
            ? null
            : checkStatePart(
                playerVitalsSchema,
                mapPlayerVitals(actor, vitals),
                CapabilityId.PlayerStatus,
                ["value", "vitals"],
                refusedFields,
              ),
        vehicle:
          vehicleState === null
            ? null
            : checkStatePart(
                vehicleStatusSchema,
                mapVehicle(vehicleState, weapons, crewRole),
                CapabilityId.PlayerStatus,
                ["value", "vehicle"],
                refusedFields,
              ),
        weapons:
          weapons === null
            ? null
            : checkStatePart(
                weaponsStatusSchema,
                mapWeapons(weapons),
                CapabilityId.PlayerStatus,
                ["value", "weapons"],
                refusedFields,
              ),
        tracked_contract:
          trackedContract !== TrackedContractInFrame.Details ||
          !contract?.details
            ? null
            : checkStatePart(
                trackedContractSchema,
                mapContractDetails(contract.details),
                CapabilityId.PlayerStatus,
                ["value", "tracked_contract"],
                refusedFields,
              ),
        last_life_event: null,
      },
    });

    const state = actor.state;
    if (state !== null && state.uec_balance !== 0n)
      values.push({
        capability_id: CapabilityId.WalletBalance,
        capability_version: 1,
        // The schema refuses a balance above `Number.MAX_SAFE_INTEGER`
        value: { balance: Number(state.uec_balance) },
      });

    if (state?.location && state.location.hierarchy.length > 0)
      values.push({
        capability_id: CapabilityId.Location,
        capability_version: 1,
        value: mapLocation(state.location, refusedFields),
      });
  }

  if (game !== null)
    values.push({
      capability_id: CapabilityId.GameSession,
      capability_version: 1,
      value: mapGameSession(game, refusedFields),
    });

  return {
    values,
    refusedFields,
    trackedContract,
    lifeEvent: findLifeEvent(events),
    hasPlayer: actor !== null,
  };
};

export const GRPC_FRAME_MAPPING_V3: GrpcFrameMapping = {
  version: 3,
  frameDefinition: TELEMETRY_STREAM_RESPONSE,
  fieldLabels: FIELD_LABELS,
  deriveStateValues,
};
