import {
  boolField,
  doubleField,
  enumField,
  floatField,
  int32Field,
  int64Field,
  messageField,
  optional,
  repeatedFloatField,
  repeatedMessageField,
  stringField,
  uint32Field,
  uint64Field,
} from "./protobufWireFormat.js";

/**
 * The messages of `TelemetryStream` of the Game Telemetry of Star Citizen,
 * package `sc.game.telemetry.v1`, as definitions of the wire format: the
 * keys are the names of the fields in the official `.proto` files
 * (`remote-control-program-definitions/game-telemetry-proto/`). The test
 * `gameTelemetryDefinitions.test.ts` checks each field number, type, label
 * and enum value against these files (decision 68). The comments of the
 * `.proto` files tell the meaning and the units of the fields.
 *
 * The enums keep the names of the values of the `.proto` files without their
 * prefix, for example `GameCrewRole.Pilot` for `ACTOR_CREW_ROLE_PILOT`. The
 * game can send a value that a newer schema adds: the mappings keep the raw
 * numbers.
 */

/** `VehicleComponentDeploymentState`, for example of the landing gear */
export enum GameDeploymentState {
  Unspecified = 0,
  Retracted = 1,
  Deploying = 2,
  Deployed = 3,
  Retracting = 4,
}

/** `VehicleDoorState.DoorOpenState` */
export enum GameDoorOpenState {
  Unspecified = 0,
  Opened = 1,
  Closed = 2,
}

/** `VehicleDoorState.DoorLockState` */
export enum GameDoorLockState {
  Unspecified = 0,
  Unlocked = 1,
  Locked = 2,
}

/** `VehicleType` */
export enum GameVehicleType {
  Unspecified = 0,
  Spaceship = 1,
  Ground = 2,
  Gravlev = 3,
  Boat = 4,
}

/**
 * `VehicleMasterMode`. A vehicle with the master mode SMP sends
 * `Unspecified`.
 */
export enum GameMasterMode {
  Unspecified = 0,
  Navigation = 1,
  Scm = 2,
  Stealth = 3,
}

/** `VehicleAnnunciator.AnnunciatorState` */
export enum GameAnnunciatorState {
  Unspecified = 0,
  Nominal = 1,
  Off = 2,
  MinorFlashing = 3,
  MinorOn = 4,
  MajorFlashing = 5,
  MajorOn = 6,
}

/** `Countermeasures.CountermeasureType` */
export enum GameCountermeasureType {
  Unspecified = 0,
  Decoy = 1,
  Noise = 2,
}

/** `GameEvent.GameEventType` */
export enum GameEventType {
  Unspecified = 0,
  ActorSpawn = 1,
  ActorDead = 2,
  ActorEnterSeat = 3,
  ActorLeaveSeat = 4,
  ActorRespawn = 5,
  ActorDowned = 6,
}

/** `ActorLocomotionState` */
export enum GameLocomotion {
  Unspecified = 0,
  OnFoot = 1,
  Eva = 2,
  Seated = 3,
}

/** `ActorCrewRole` */
export enum GameCrewRole {
  Unspecified = 0,
  Pilot = 1,
  Gunner = 2,
  Crew = 3,
}

/** `ActorOperatorMode`. The value 10 is reserved. */
export enum GameOperatorMode {
  Unspecified = 0,
  Inactive = 1,
  Flight = 2,
  Combat = 3,
  Turret = 4,
  Missile = 5,
  Scanning = 6,
  Mining = 7,
  QuantumNavigation = 8,
  Refuel = 9,
  Salvage = 11,
}

/** `QuantumTravelState` */
export enum GameQuantumTravelState {
  Unspecified = 0,
  Off = 1,
  Idle = 2,
  Aligning = 3,
  Traveling = 4,
  Cooldown = 5,
}

/** `GameState` */
export enum GameSessionState {
  Unspecified = 0,
  /** The main menu, or no game session */
  FrontEnd = 1,
  Loading = 2,
  InGame = 3,
}

const AVAILABILITY = {
  enabled: boolField(1),
  active: boolField(2),
};

const GAUGE = {
  current: floatField(1),
  max: floatField(2),
};

const VEHICLE_DOOR_STATE = {
  open_state: enumField(1, GameDoorOpenState),
  lock_state: enumField(2, GameDoorLockState),
};

const VEHICLE_FLIGHT_SETTINGS = {
  ifcs_coupled: messageField(1, AVAILABILITY),
  ifcs_esp: messageField(2, AVAILABILITY),
  ifcs_gravity_compensation: messageField(3, AVAILABILITY),
  ifcs_g_safe: messageField(4, AVAILABILITY),
  ifcs_cruise_mode: messageField(5, AVAILABILITY),
  ifcs_spacebreak_enables_boost: boolField(6),
  ifcs_speed_limiter: messageField(7, AVAILABILITY),
  ifcs_proximity_assist: messageField(8, AVAILABILITY),
  ifcs_proximity_assist_landing: messageField(9, AVAILABILITY),
  ifcs_stability: messageField(10, AVAILABILITY),
  ifcs_core: messageField(11, AVAILABILITY),
  advanced_hud_enabled_scm: boolField(12),
  advanced_hud_enabled_nav: boolField(13),
  advanced_hud_labels: boolField(14),
  course_prediction: boolField(15),
  ifcs_wind_compensation: messageField(16, AVAILABILITY),
  ifcs_g_safe_disabled_by_boost: boolField(17),
  ifcs_command_behaviour: messageField(18, AVAILABILITY),
  flight_light_amplification: boolField(19),
};

const VEHICLE_FLIGHT_STATE = {
  is_landed: boolField(1),
  gear: optional(enumField(2, GameDeploymentState)),
  vtol: optional(enumField(3, GameDeploymentState)),
  transformation: optional(enumField(4, GameDeploymentState)),
};

const VEHICLE_THRUSTER_BOOST = {
  engaged: boolField(1),
  output: floatField(2),
  reserves: floatField(3),
  critical: boolField(4),
};

const VEHICLE_FLIGHT_INSTRUMENTS = {
  speed: floatField(1),
  hydrogen_fuel: floatField(2),
  quantum_fuel: optional(floatField(3)),
  g_meter: messageField(4, GAUGE),
  boost: messageField(5, VEHICLE_THRUSTER_BOOST),
  altitude: optional(floatField(6)),
  radar_altitude: floatField(7),
  vertical_speed_indicator: floatField(8),
  atmospheric_density: floatField(9),
  heading: floatField(10),
};

const VEHICLE_FLIGHT = {
  state: messageField(1, VEHICLE_FLIGHT_STATE),
  settings: messageField(2, VEHICLE_FLIGHT_SETTINGS),
  instruments: messageField(3, VEHICLE_FLIGHT_INSTRUMENTS),
};

const VEHICLE_POWER_STATE = {
  powerplants: boolField(1),
  engines: boolField(2),
  weapons: boolField(3),
  coolers: boolField(4),
  life_support: boolField(5),
  gravity_generators: boolField(6),
  sensors: boolField(7),
  shield_generators: boolField(8),
  shield_emitters: boolField(9),
};

const VEHICLE_ANNUNCIATOR = {
  pwr: enumField(1, GameAnnunciatorState),
  wpn: enumField(2, GameAnnunciatorState),
  thr: enumField(3, GameAnnunciatorState),
  shld: enumField(4, GameAnnunciatorState),
  cool: enumField(5, GameAnnunciatorState),
  qdrv: enumField(6, GameAnnunciatorState),
  radr: enumField(7, GameAnnunciatorState),
  prox: enumField(8, GameAnnunciatorState),
  hit: enumField(9, GameAnnunciatorState),
  misl: enumField(10, GameAnnunciatorState),
};

const VEHICLE_SHIELDS = {
  level: floatField(1),
  /** In the order Front, Back, Left, Right: 1, 2 or 4 faces */
  faces: repeatedFloatField(2),
};

const VEHICLE_MASTER_MODE_STATE = {
  mode: enumField(1, GameMasterMode),
  spooled: boolField(2),
};

const LOCATION_NAME = {
  id: stringField(1),
  display_name: stringField(2),
};

const VEHICLE_QUANTUM_TRAVEL = {
  state: enumField(1, GameQuantumTravelState),
  spool_ratio: floatField(2),
  calibration_ratio: floatField(3),
  destination: messageField(4, LOCATION_NAME),
  eta_seconds: optional(floatField(5)),
  remaining_distance_m: optional(doubleField(6)),
};

const VEHICLE_STATE = {
  name: stringField(1),
  class_name: stringField(2),
  manufacturer: stringField(3),
  type: enumField(4, GameVehicleType),
  lights_enabled: boolField(5),
  doors: messageField(6, VEHICLE_DOOR_STATE),
  annunciators: messageField(7, VEHICLE_ANNUNCIATOR),
  flight: messageField(8, VEHICLE_FLIGHT),
  power: messageField(9, VEHICLE_POWER_STATE),
  shields: messageField(10, VEHICLE_SHIELDS),
  health: optional(floatField(11)),
  master_mode: messageField(12, VEHICLE_MASTER_MODE_STATE),
  quantum_travel: messageField(13, VEHICLE_QUANTUM_TRAVEL),
};

const VEHICLE_FRAME = {
  state: messageField(2, VEHICLE_STATE),
};

const WEAPONS_SETTINGS = {
  fallback_convergence_distance: boolField(1),
  magnified_ui: boolField(2),
  precision_lines: boolField(3),
  staggered_fire: boolField(4),
  use_lag_pips: boolField(5),
  use_single_pips: boolField(6),
  use_fading_pips: boolField(7),
  gimbals_locked: boolField(8),
};

const WEAPON_STATE = {
  name: stringField(1),
  is_powered: boolField(2),
  ready_to_fire: boolField(3),
  contained_in_preset: boolField(4),
};

const COUNTERMEASURES = {
  type: enumField(1, GameCountermeasureType),
  amount: uint32Field(2),
};

const WEAPONS_FRAME = {
  settings: messageField(1, WEAPONS_SETTINGS),
  preset_index: uint32Field(2),
  preset_name: stringField(3),
  weapons: repeatedMessageField(4, WEAPON_STATE),
  countermeasures: repeatedMessageField(5, COUNTERMEASURES),
};

const GAME_EVENT = {
  type: enumField(1, GameEventType),
};

const EVENTS_FRAME = {
  events: repeatedMessageField(1, GAME_EVENT),
};

const AXIS_FEEDBACK = {
  resistance: floatField(1),
  damping: floatField(2),
};

const FEEDBACK_AXES = {
  x: messageField(1, AXIS_FEEDBACK),
  y: messageField(2, AXIS_FEEDBACK),
  z: messageField(3, AXIS_FEEDBACK),
};

const FORCE_FEEDBACK_FRAME = {
  angular: messageField(2, FEEDBACK_AXES),
  linear: messageField(3, FEEDBACK_AXES),
  gunfire: floatField(4),
  stick_shaker: floatField(5),
};

const ACTOR_LOCATION = {
  hierarchy: repeatedMessageField(1, LOCATION_NAME),
  jurisdiction: messageField(2, LOCATION_NAME),
  armistice_zone: boolField(3),
};

const ACTOR_VITALS = {
  health: messageField(1, GAUGE),
  oxygen: messageField(2, GAUGE),
  hunger: messageField(3, GAUGE),
  thirst: messageField(4, GAUGE),
  body_temperature: messageField(5, GAUGE),
  heart_rate: floatField(7),
  gravity: floatField(8),
  pressure: floatField(9),
  intoxication_level: int32Field(10),
};

const ACTOR_ENVIRONMENT = {
  external_temperature: floatField(1),
  ambient_radiation_rate: floatField(2),
  breathable_atmosphere: boolField(3),
};

const CONTRACT_OBJECTIVE = {
  text: stringField(1),
};

const CONTRACT_DETAILS = {
  contract_id: stringField(1),
  title: stringField(2),
  giver_name: stringField(3),
  current_objective: messageField(4, CONTRACT_OBJECTIVE),
  objectives_completed: uint32Field(5),
  objectives_total: uint32Field(6),
  ends_at_unix_ms: optional(int64Field(7)),
};

const ACTOR_CONTRACT = {
  revision: uint32Field(1),
  details: messageField(2, CONTRACT_DETAILS),
};

const ACTOR_STATE = {
  locomotion: enumField(1, GameLocomotion),
  crew_role: enumField(2, GameCrewRole),
  seat_name: stringField(3),
  uec_balance: int64Field(4),
  operator_mode: optional(enumField(5, GameOperatorMode)),
  location: messageField(6, ACTOR_LOCATION),
  tracked_contract: messageField(7, ACTOR_CONTRACT),
  crime_stat: uint32Field(8),
  player_name: stringField(9),
};

const ACTOR_FRAME = {
  vitals: messageField(1, ACTOR_VITALS),
  state: messageField(2, ACTOR_STATE),
  environment: messageField(3, ACTOR_ENVIRONMENT),
};

const TURRET_FRAME = {
  light_amplification: boolField(1),
};

const FRAME_HEADER = {
  sequence: uint64Field(1),
  game_time_unix_ms: int64Field(2),
};

const VIDEO_MEMORY = {
  used_mb: uint32Field(1),
  budget_mb: uint32Field(2),
};

const NETWORK_STATS = {
  ping_ms: floatField(1),
  packet_loss_percent: floatField(2),
  bits_per_second_in: uint32Field(3),
  bits_per_second_out: uint32Field(4),
};

const SERVER_PERFORMANCE = {
  fps: floatField(1),
  min_frame_time_ms: floatField(2),
  max_frame_time_ms: floatField(3),
  hitch_count: uint32Field(4),
};

const GAME_DEBUG_INFO = {
  fps: floatField(1),
  frame_time_ms: floatField(2),
  main_thread_ms: floatField(3),
  render_thread_ms: floatField(4),
  gpu_ms: optional(floatField(5)),
  vram: messageField(6, VIDEO_MEMORY),
  network: messageField(7, NETWORK_STATS),
  server: messageField(8, SERVER_PERFORMANCE),
  universe_time_unix_ms: int64Field(9),
  shard_id: optional(stringField(10)),
  shard_name: optional(stringField(11)),
};

const GAME_FRAME = {
  state: enumField(1, GameSessionState),
  menu_open: boolField(2),
  game_mode: stringField(3),
  debug: messageField(5, GAME_DEBUG_INFO),
};

/** `TelemetryStreamResponse`: one message of `TelemetryStream` */
export const TELEMETRY_STREAM_RESPONSE = {
  header: messageField(1, FRAME_HEADER),
  vehicle: messageField(3, VEHICLE_FRAME),
  weapons: messageField(4, WEAPONS_FRAME),
  events: messageField(5, EVENTS_FRAME),
  actor: messageField(6, ACTOR_FRAME),
  force_feedback: messageField(7, FORCE_FEEDBACK_FRAME),
  turret: messageField(8, TURRET_FRAME),
  game: messageField(9, GAME_FRAME),
};
