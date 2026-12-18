import { CapabilityId } from "./catalog.js";
import {
  checkStatePart,
  TrackedContractInFrame,
  type DerivedStateValues,
  type GrpcFrameFieldLabel,
  type GrpcFrameMapping,
  type RefusedStateField,
} from "./grpcFrameMapping.js";
import {
  boolField,
  createDefaultProtobufMessage,
  decodeProtobufMessage,
  doubleField,
  floatField,
  int32Field,
  int64Field,
  messageField,
  packedFloatsField,
  repeatedMessageField,
  stringField,
  type DecodedProtobufMessage,
} from "./protobufWireFormat.js";
import {
  gameDebugInfoSchema,
  gameNamedIdSchema,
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
 * Mapping version 2: the frames of `TelemetryStream` of Star Citizen 5.0
 * (the Game Telemetry of the PTU, build 13459838) to `player_status` version
 * 2, `wallet_balance` version 1, `location` version 1 and `game_session`
 * version 1. The source is the field map of the PTU 5.0 in
 * `docs/architecture/remote-control-program/grpc-interface.md`, from the
 * recordings of 2026-12-18. The shared test data of the gRPC frames
 * (`remote-control-program-fixtures/grpc-frames/cases-5.0.json`) contains
 * the expected values.
 *
 * The definitions contain only the fields of the capabilities whose meaning
 * the field map shows (decision 40). The paths in the comments are field
 * numbers, and the names are our names. The enums of the game stay numbers
 * (see the enums of `stateValues.ts`). The flags of the game are numbers
 * too: the field map gives a flag only for the value 1.
 */

/** A value with its maximum, for example the health */
const STAT = {
  current: floatField(1),
  maximum: floatField(2),
};

/** 6.1.5. Field 2 (always 100) has no known meaning. */
const BODY_TEMPERATURE = {
  /** In °C */
  current: floatField(1),
};

/** 6.1 */
const VITALS = {
  health: messageField(1, STAT),
  oxygen: messageField(2, STAT),
  hunger: messageField(3, STAT),
  thirst: messageField(4, STAT),
  bodyTemperature: messageField(5, BODY_TEMPERATURE),
  heartRate: floatField(7),
  gravity: floatField(8),
  pressure: floatField(9),
};

/** An id of the game with its name, for example 6.2.6.1 and 3.2.13.4 */
const NAMED_ID = {
  /** For example `Nyx_Levski` */
  id: stringField(1),
  /** For example `Levski` */
  name: stringField(2),
};

/** 6.2.6 */
const LOCATION = {
  /** From the system down to the area. In space only the system. */
  locations: repeatedMessageField(1, NAMED_ID),
  jurisdiction: messageField(2, NAMED_ID),
  /** A flag */
  isArmisticeZone: int32Field(3),
};

/** 6.2.7.2.4 */
const CONTRACT_OBJECTIVE = {
  /** For example `Go to Glaciem Ring Cluster` */
  text: stringField(1),
};

/**
 * 6.2.7.2: only in the one frame where the contract became tracked. Field 6
 * (probably the count of the objectives) is not clear.
 */
const CONTRACT_DETAILS = {
  /** A UUID */
  id: stringField(1),
  title: stringField(2),
  giver: stringField(3),
  objective: messageField(4, CONTRACT_OBJECTIVE),
};

/** 6.2.7: present while the player tracks a contract */
const TRACKED_CONTRACT = {
  /** 1 while a contract is tracked */
  isTracked: int32Field(1),
  details: messageField(2, CONTRACT_DETAILS),
};

/** 6.2 */
const PLAYER_STATE = {
  /** 1 on foot, 2 EVA, 3 seated */
  locomotion: int32Field(1),
  /** 1 in the pilot seat of a powered ship. Absent on foot. */
  crewRole: int32Field(2),
  /** For example `RSI_Apollo_SCItem_SeatDashboard_Pilot_100000000002` */
  seatName: stringField(3),
  /** In aUEC */
  walletBalance: int64Field(4),
  /** 3 guns, 4 missiles, 6 scanning, 8 quantum. Absent on foot. */
  operatorMode: int32Field(5),
  /** Absent in the main menu and while the game loads */
  location: messageField(6, LOCATION),
  trackedContract: messageField(7, TRACKED_CONTRACT),
  /** The handle of the player */
  playerName: stringField(9),
};

/** 6.3 */
const SURROUNDINGS = {
  /** In °C */
  outsideTemperature: floatField(1),
  /** Absent outside the breathable air */
  hasBreathableAir: boolField(3),
};

/** 6 */
const PLAYER = {
  vitals: messageField(1, VITALS),
  state: messageField(2, PLAYER_STATE),
  surroundings: messageField(3, SURROUNDINGS),
};

/** 4.1: flags */
const WEAPON_SETTINGS = {
  hasUiScale: int32Field(2),
  hasPrecisionLines: int32Field(3),
  hasStaggeredFire: int32Field(4),
  /** Off: the PIP mode "lead" */
  hasPipLag: int32Field(5),
  /** Off: the PIP of the combined weapon group */
  hasPipSingle: int32Field(6),
  hasPipFade: int32Field(7),
  isGimbalLocked: int32Field(8),
};

/** 4.4[n]. Field 4 (always on) is not clear. */
const WEAPON = {
  /** With the entity id, for example `KLWE_LaserRepeater_S4_100000000013` */
  name: stringField(1),
  /** A flag: the weapon has power */
  isPowered: int32Field(2),
  /** A flag: off in the operator mode "scanning" */
  isReady: int32Field(3),
};

/**
 * 4.5[n]. Only the pilot seat has the counts. In the turret, the types come
 * without a count.
 */
const COUNTERMEASURE = {
  /** 1 decoys, 2 noise */
  type: int32Field(1),
  /** The count that is left */
  count: int32Field(2),
};

/** 4 */
const WEAPONS = {
  settings: messageField(1, WEAPON_SETTINGS),
  weapons: repeatedMessageField(4, WEAPON),
  countermeasures: repeatedMessageField(5, COUNTERMEASURE),
};

/** 3.2.6. Field 2 (always 1) is not clear. */
const DOORS = {
  /** 1 open, 2 closed */
  state: int32Field(1),
};

/** 3.2.8.1 */
const LANDING = {
  /** A flag. Off after the take-off. */
  isLanded: int32Field(1),
  /** 3 down, 4 while it moves, 1 up */
  landingGear: int32Field(2),
};

/**
 * A setting of the flight with two flags: field 1 is the setting, field 2
 * probably tells whether it is active
 */
const FLIGHT_SETTING = {
  isOn: int32Field(1),
};

/** 3.2.8.2. The fields 2, 6, 8, 9, 10, 11, 15, 17 and 18 are not clear. */
const FLIGHT_SETTINGS = {
  /** Absent with its fields in decoupled mode */
  coupling: messageField(1, FLIGHT_SETTING),
  gravityCompensation: messageField(3, FLIGHT_SETTING),
  gSafe: messageField(4, FLIGHT_SETTING),
  /** Off: the normal throttle */
  stickyThrottle: messageField(5, FLIGHT_SETTING),
  speedLimiter: messageField(7, FLIGHT_SETTING),
  /** A flag */
  advancedHud: int32Field(12),
  windCompensation: messageField(16, FLIGHT_SETTING),
  /** A flag */
  lightAmplification: int32Field(19),
};

/** 3.2.8.3.4. Field 2 is not clear. */
const G_LOAD = {
  current: floatField(1),
};

/** 3.2.8.3.5 */
const BOOST = {
  /** A ratio from 0 to 1. It falls while the ship boosts. */
  capacity: floatField(3),
};

/** 3.2.8.3. The fields 3, 8, 9 and 10 are not clear. */
const FLIGHT_INSTRUMENTS = {
  /** In m/s */
  speed: floatField(1),
  /** A ratio from 0 to 1. Only with power of the thrusters. */
  hydrogenFuel: floatField(2),
  gLoad: messageField(4, G_LOAD),
  boost: messageField(5, BOOST),
  /** In m. The largest float value (`FLT_MAX`) in space. */
  altitudeAboveGround: floatField(7),
};

/** 3.2.8 */
const VEHICLE_FLIGHT = {
  landing: messageField(1, LANDING),
  settings: messageField(2, FLIGHT_SETTINGS),
  instruments: messageField(3, FLIGHT_INSTRUMENTS),
};

/** 3.2.9: flags. The fields 4, 5 and 7 are not clear. */
const POWER = {
  main: int32Field(1),
  thrusters: int32Field(2),
  weapons: int32Field(3),
  /** Fields 8 and 9 are both off with the shields off and in NAV mode */
  shields: int32Field(8),
  shieldsSecond: int32Field(9),
};

/** 3.2.10 */
const SHIELDS = {
  /** A ratio of all shields. Absent at 0. */
  total: floatField(1),
  /** A ratio for each shield face */
  faces: packedFloatsField(2),
};

/** 3.2.12. Field 2 is not clear. */
const MASTER_MODE = {
  /** 1 NAV, 2 SCM */
  mode: int32Field(1),
};

/** 3.2.13 */
const QUANTUM_TRAVEL = {
  /** 1 off, 2 idle, 3 aligning, 4 traveling, 5 cooldown */
  state: int32Field(1),
  /** A ratio. Only in NAV mode. */
  spool: floatField(2),
  /** A ratio. From the selection of a destination. */
  calibration: floatField(3),
  destination: messageField(4, NAMED_ID),
  /** In seconds */
  timeToArrival: floatField(5),
  /** In m */
  distance: doubleField(6),
};

/** 3.2. The fields 4 and 7 are not clear. */
const VEHICLE_DETAILS = {
  /** The display name, for example `RSI Apollo Medivac` */
  name: stringField(1),
  /** For example `RSI_Apollo_Medivac` */
  className: stringField(2),
  /** For example `Roberts Space Industries` */
  manufacturer: stringField(3),
  /** A flag: the lights are on */
  lights: int32Field(5),
  doors: messageField(6, DOORS),
  flight: messageField(8, VEHICLE_FLIGHT),
  power: messageField(9, POWER),
  shields: messageField(10, SHIELDS),
  /** A ratio */
  hullHealth: floatField(11),
  masterMode: messageField(12, MASTER_MODE),
  quantumTravel: messageField(13, QUANTUM_TRAVEL),
};

/** 3 */
const VEHICLE = {
  details: messageField(2, VEHICLE_DETAILS),
};

/** 9.5.6 */
const VIDEO_MEMORY = {
  /** Probably in MB */
  used: int32Field(1),
  /** Probably in MB */
  budget: int32Field(2),
};

/** 9.5.7. The fields 3 and 4 are not clear. */
const NETWORK = {
  /** In ms */
  ping: floatField(1),
};

/** 9.5.8. The fields 2 and 3 are not clear. */
const SERVER = {
  framesPerSecond: floatField(1),
};

/**
 * 9.5: only with the setting "Game Telemetry Debug Info". The fields 3, 4
 * and 5 are not clear.
 */
const DEBUG_INFO = {
  framesPerSecond: floatField(1),
  /** In ms */
  frameTime: floatField(2),
  videoMemory: messageField(6, VIDEO_MEMORY),
  network: messageField(7, NETWORK),
  server: messageField(8, SERVER),
  /** The unit is not known */
  universeTime: int64Field(9),
  /** For example `ptu_use1b_13459838_010` */
  shard: stringField(10),
};

/** 9 */
const GAME = {
  /** 1 main menu, 2 loading, 3 in the universe */
  state: int32Field(1),
  /** `SC_Default` in the universe, `SC_Frontend` in the main menu */
  gameMode: stringField(3),
  debugInfo: messageField(5, DEBUG_INFO),
};

/** One message of the stream. The field 1 is not clear. */
const TELEMETRY_FRAME = {
  /** Present only while the player sits in a powered vehicle */
  vehicle: messageField(3, VEHICLE),
  weapons: messageField(4, WEAPONS),
  /** Absent in the main menu and while the game loads */
  player: messageField(6, PLAYER),
  game: messageField(9, GAME),
};

/**
 * The place of each field in the values of the states. The two flags of the
 * shields (3.2.9.8 and 3.2.9.9) give one value. The type of a countermeasure
 * (4.5.1) tells whether its count (4.5.2) is `decoys` or `noise`.
 */
const FIELD_LABELS: Readonly<Record<string, GrpcFrameFieldLabel>> = {
  "6.1.1.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vitals.health.current",
  },
  "6.1.1.2": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vitals.health.maximum",
  },
  "6.1.2.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vitals.oxygen.current",
  },
  "6.1.2.2": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vitals.oxygen.maximum",
  },
  "6.1.3.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vitals.hunger.current",
  },
  "6.1.3.2": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vitals.hunger.maximum",
  },
  "6.1.4.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vitals.thirst.current",
  },
  "6.1.4.2": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vitals.thirst.maximum",
  },
  "6.1.5.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vitals.body_temperature",
  },
  "6.1.7": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vitals.heart_rate",
  },
  "6.1.8": { capabilityId: CapabilityId.PlayerStatus, path: "vitals.gravity" },
  "6.1.9": { capabilityId: CapabilityId.PlayerStatus, path: "vitals.pressure" },
  "6.2.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vitals.locomotion",
  },
  "6.2.2": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vitals.crew_role",
  },
  "6.2.3": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vitals.seat_name",
  },
  "6.2.5": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vitals.operator_mode",
  },
  "6.2.9": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vitals.player_name",
  },
  "6.3.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vitals.outside_temperature",
  },
  "6.3.3": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vitals.has_breathable_air",
  },
  "6.2.7.2.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "tracked_contract.id",
  },
  "6.2.7.2.2": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "tracked_contract.title",
  },
  "6.2.7.2.3": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "tracked_contract.giver",
  },
  "6.2.7.2.4.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "tracked_contract.objective",
  },
  "3.2.1": { capabilityId: CapabilityId.PlayerStatus, path: "vehicle.name" },
  "3.2.2": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.class_name",
  },
  "3.2.3": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.manufacturer",
  },
  "3.2.5": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.has_lights_on",
  },
  "3.2.6.1": { capabilityId: CapabilityId.PlayerStatus, path: "vehicle.doors" },
  "3.2.8.1.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.is_landed",
  },
  "3.2.8.1.2": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.landing_gear",
  },
  // An empty message of a flight setting: the setting is off
  "3.2.8.2.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.flight_settings.is_coupled",
  },
  "3.2.8.2.3": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.flight_settings.has_gravity_compensation",
  },
  "3.2.8.2.4": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.flight_settings.has_g_safe",
  },
  "3.2.8.2.5": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.flight_settings.has_sticky_throttle",
  },
  "3.2.8.2.7": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.flight_settings.has_speed_limiter",
  },
  "3.2.8.2.16": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.flight_settings.has_wind_compensation",
  },
  // An empty message of flags: all flags are off
  "3.2.9": { capabilityId: CapabilityId.PlayerStatus, path: "vehicle.power" },
  "4.1": { capabilityId: CapabilityId.PlayerStatus, path: "weapons.settings" },
  "3.2.8.2.1.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.flight_settings.is_coupled",
  },
  "3.2.8.2.3.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.flight_settings.has_gravity_compensation",
  },
  "3.2.8.2.4.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.flight_settings.has_g_safe",
  },
  "3.2.8.2.5.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.flight_settings.has_sticky_throttle",
  },
  "3.2.8.2.7.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.flight_settings.has_speed_limiter",
  },
  "3.2.8.2.12": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.flight_settings.has_advanced_hud",
  },
  "3.2.8.2.16.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.flight_settings.has_wind_compensation",
  },
  "3.2.8.2.19": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.flight_settings.has_light_amplification",
  },
  "3.2.8.3.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.speed",
  },
  "3.2.8.3.2": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.hydrogen_fuel",
  },
  "3.2.8.3.4.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.g_load",
  },
  "3.2.8.3.5.3": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.boost_capacity",
  },
  "3.2.8.3.7": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.altitude_above_ground",
  },
  "3.2.9.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.power.main",
  },
  "3.2.9.2": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.power.thrusters",
  },
  "3.2.9.3": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.power.weapons",
  },
  "3.2.9.8": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.power.shields",
  },
  "3.2.9.9": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.power.shields",
  },
  "3.2.10.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.shields.total",
  },
  "3.2.10.2": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.shields.faces",
  },
  "3.2.11": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.hull_health",
  },
  "3.2.12.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.master_mode",
  },
  "3.2.13.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.quantum_travel.state",
  },
  "3.2.13.2": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.quantum_travel.spool",
  },
  "3.2.13.3": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.quantum_travel.calibration",
  },
  "3.2.13.4.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.quantum_travel.destination.id",
  },
  "3.2.13.4.2": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.quantum_travel.destination.name",
  },
  "3.2.13.5": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.quantum_travel.time_to_arrival_seconds",
  },
  "3.2.13.6": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.quantum_travel.distance_meters",
  },
  "4.1.2": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "weapons.settings.has_ui_scale",
  },
  "4.1.3": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "weapons.settings.has_precision_lines",
  },
  "4.1.4": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "weapons.settings.has_staggered_fire",
  },
  "4.1.5": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "weapons.settings.has_pip_lag",
  },
  "4.1.6": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "weapons.settings.has_pip_single",
  },
  "4.1.7": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "weapons.settings.has_pip_fade",
  },
  "4.1.8": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "weapons.settings.is_gimbal_locked",
  },
  "4.4.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "weapons.weapons[].name",
  },
  "4.4.2": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "weapons.weapons[].is_powered",
  },
  "4.4.3": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "weapons.weapons[].is_ready",
  },
  "4.5.1": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.countermeasures",
  },
  "4.5.2": {
    capabilityId: CapabilityId.PlayerStatus,
    path: "vehicle.countermeasures",
  },
  "6.2.4": { capabilityId: CapabilityId.WalletBalance, path: "balance" },
  "6.2.6.1.1": { capabilityId: CapabilityId.Location, path: "locations[].id" },
  "6.2.6.1.2": {
    capabilityId: CapabilityId.Location,
    path: "locations[].name",
  },
  "6.2.6.2.1": { capabilityId: CapabilityId.Location, path: "jurisdiction.id" },
  "6.2.6.2.2": {
    capabilityId: CapabilityId.Location,
    path: "jurisdiction.name",
  },
  "6.2.6.3": { capabilityId: CapabilityId.Location, path: "is_armistice_zone" },
  "9.1": { capabilityId: CapabilityId.GameSession, path: "state" },
  "9.3": { capabilityId: CapabilityId.GameSession, path: "game_mode" },
  "9.5.1": {
    capabilityId: CapabilityId.GameSession,
    path: "debug.frames_per_second",
  },
  "9.5.2": {
    capabilityId: CapabilityId.GameSession,
    path: "debug.frame_time_milliseconds",
  },
  "9.5.6.1": {
    capabilityId: CapabilityId.GameSession,
    path: "debug.video_memory_used",
  },
  "9.5.6.2": {
    capabilityId: CapabilityId.GameSession,
    path: "debug.video_memory_budget",
  },
  "9.5.7.1": {
    capabilityId: CapabilityId.GameSession,
    path: "debug.ping_milliseconds",
  },
  "9.5.8.1": {
    capabilityId: CapabilityId.GameSession,
    path: "debug.server_frames_per_second",
  },
  "9.5.9": {
    capabilityId: CapabilityId.GameSession,
    path: "debug.universe_time",
  },
  "9.5.10": { capabilityId: CapabilityId.GameSession, path: "debug.shard" },
};

/** The paths of the packed floats of the definitions */
const PACKED_FLOAT_PATHS = ["3.2.10.2"];

/**
 * In space, where the game has no ground, it gives the largest float value
 * (`FLT_MAX`, 3.4e38) as the altitude above the ground. An altitude from this
 * limit means "no ground". The comparison uses the limit as a 32-bit float,
 * like the values of the frame.
 */
const NO_GROUND_ALTITUDE = Math.fround(1e30);

/** The value of a flag of the game that is on */
const FLAG_ON = 1;

/** The crew role of the pilot seat (6.2.2) */
const PILOT_CREW_ROLE = 1;

/** The types of the countermeasures (4.5.1) */
const DECOY_TYPE = 1;
const NOISE_TYPE = 2;

/** An absent text of proto3 is empty */
const toNullableText = (text: string) => (text === "" ? null : text);

/** An absent number of proto3 is 0 */
const toNullableNumber = (value: number) => (value === 0 ? null : value);

const isFlagOn = (flag: number | undefined) => flag === FLAG_ON;

const mapStat = (
  stat: DecodedProtobufMessage<typeof STAT> | null,
): StatValue => ({
  current: stat?.current ?? 0,
  maximum: stat?.maximum ?? 0,
});

const mapNamedId = (
  namedId: DecodedProtobufMessage<typeof NAMED_ID>,
): GameNamedId => ({ id: namedId.id, name: namedId.name });

const mapPlayerVitals = (
  player: DecodedProtobufMessage<typeof PLAYER>,
  vitals: DecodedProtobufMessage<typeof VITALS>,
): PlayerVitals => {
  const state = player.state ?? createDefaultProtobufMessage(PLAYER_STATE);
  const surroundings =
    player.surroundings ?? createDefaultProtobufMessage(SURROUNDINGS);

  return {
    health: mapStat(vitals.health),
    oxygen: mapStat(vitals.oxygen),
    hunger: mapStat(vitals.hunger),
    thirst: mapStat(vitals.thirst),
    body_temperature: vitals.bodyTemperature?.current ?? 0,
    heart_rate: vitals.heartRate,
    gravity: vitals.gravity,
    pressure: vitals.pressure,
    locomotion: state.locomotion,
    crew_role: state.crewRole,
    seat_name: toNullableText(state.seatName),
    outside_temperature: surroundings.outsideTemperature,
    has_breathable_air: surroundings.hasBreathableAir,
    player_name: toNullableText(state.playerName),
    operator_mode: toNullableNumber(state.operatorMode),
  };
};

/**
 * Only the pilot seat has the counts. In a different seat, the game gives
 * the types without a count, which is the same as 0: thus no counts.
 */
const mapCountermeasures = (
  weapons: DecodedProtobufMessage<typeof WEAPONS> | null,
  crewRole: number,
) => {
  if (crewRole !== PILOT_CREW_ROLE || weapons === null) return null;

  const counts = { decoys: 0, noise: 0 };
  for (const countermeasure of weapons.countermeasures) {
    if (countermeasure.type === DECOY_TYPE)
      counts.decoys = countermeasure.count;
    else if (countermeasure.type === NOISE_TYPE)
      counts.noise = countermeasure.count;
  }
  return counts;
};

const mapQuantumTravel = (
  quantumTravel: DecodedProtobufMessage<typeof QUANTUM_TRAVEL>,
): VehicleStatus["quantum_travel"] => ({
  state: quantumTravel.state,
  spool: quantumTravel.spool,
  calibration: quantumTravel.calibration,
  destination:
    quantumTravel.destination === null
      ? null
      : mapNamedId(quantumTravel.destination),
  time_to_arrival_seconds: toNullableNumber(quantumTravel.timeToArrival),
  distance_meters: toNullableNumber(quantumTravel.distance),
});

const mapVehicle = (
  vehicle: DecodedProtobufMessage<typeof VEHICLE>,
  weapons: DecodedProtobufMessage<typeof WEAPONS> | null,
  crewRole: number,
): VehicleStatus => {
  const details =
    vehicle.details ?? createDefaultProtobufMessage(VEHICLE_DETAILS);
  const flight = details.flight ?? createDefaultProtobufMessage(VEHICLE_FLIGHT);
  const instruments =
    flight.instruments ?? createDefaultProtobufMessage(FLIGHT_INSTRUMENTS);
  const settings =
    flight.settings ?? createDefaultProtobufMessage(FLIGHT_SETTINGS);
  const power = details.power ?? createDefaultProtobufMessage(POWER);

  return {
    name: details.name,
    class_name: details.className,
    manufacturer: toNullableText(details.manufacturer),
    speed: instruments.speed,
    hydrogen_fuel: instruments.hydrogenFuel,
    boost_capacity: instruments.boost?.capacity ?? 0,
    g_load: instruments.gLoad?.current ?? 0,
    altitude_above_ground:
      instruments.altitudeAboveGround < NO_GROUND_ALTITUDE
        ? instruments.altitudeAboveGround
        : null,
    countermeasures: mapCountermeasures(weapons, crewRole),
    power: {
      main: isFlagOn(power.main),
      thrusters: isFlagOn(power.thrusters),
      weapons: isFlagOn(power.weapons),
      shields: isFlagOn(power.shields) && isFlagOn(power.shieldsSecond),
    },
    has_lights_on: isFlagOn(details.lights),
    is_landed: isFlagOn(flight.landing?.isLanded),
    landing_gear: flight.landing?.landingGear ?? 0,
    doors: details.doors?.state ?? 0,
    master_mode: details.masterMode?.mode ?? 0,
    shields: {
      total: details.shields?.total ?? 0,
      faces: details.shields?.faces ?? [],
    },
    hull_health: details.hullHealth,
    flight_settings: {
      is_coupled: isFlagOn(settings.coupling?.isOn),
      has_gravity_compensation: isFlagOn(settings.gravityCompensation?.isOn),
      has_g_safe: isFlagOn(settings.gSafe?.isOn),
      has_sticky_throttle: isFlagOn(settings.stickyThrottle?.isOn),
      has_speed_limiter: isFlagOn(settings.speedLimiter?.isOn),
      has_advanced_hud: isFlagOn(settings.advancedHud),
      has_wind_compensation: isFlagOn(settings.windCompensation?.isOn),
      has_light_amplification: isFlagOn(settings.lightAmplification),
    },
    quantum_travel: mapQuantumTravel(
      details.quantumTravel ?? createDefaultProtobufMessage(QUANTUM_TRAVEL),
    ),
  };
};

const mapWeapons = (
  weapons: DecodedProtobufMessage<typeof WEAPONS>,
): WeaponsStatus => {
  const settings =
    weapons.settings ?? createDefaultProtobufMessage(WEAPON_SETTINGS);

  return {
    settings: {
      is_gimbal_locked: isFlagOn(settings.isGimbalLocked),
      has_staggered_fire: isFlagOn(settings.hasStaggeredFire),
      has_pip_lag: isFlagOn(settings.hasPipLag),
      has_pip_single: isFlagOn(settings.hasPipSingle),
      has_pip_fade: isFlagOn(settings.hasPipFade),
      has_precision_lines: isFlagOn(settings.hasPrecisionLines),
      has_ui_scale: isFlagOn(settings.hasUiScale),
    },
    weapons: weapons.weapons.map((weapon) => ({
      name: weapon.name,
      is_powered: isFlagOn(weapon.isPowered),
      is_ready: isFlagOn(weapon.isReady),
    })),
  };
};

const mapContractDetails = (
  details: DecodedProtobufMessage<typeof CONTRACT_DETAILS>,
): TrackedContract => ({
  id: details.id,
  title: details.title,
  giver: details.giver,
  objective: toNullableText(details.objective?.text ?? ""),
});

const getTrackedContractInFrame = (
  trackedContract: DecodedProtobufMessage<typeof TRACKED_CONTRACT> | null,
) => {
  if (trackedContract === null) return TrackedContractInFrame.None;
  if (trackedContract.details !== null) return TrackedContractInFrame.Details;
  return isFlagOn(trackedContract.isTracked)
    ? TrackedContractInFrame.WithoutDetails
    : TrackedContractInFrame.None;
};

const mapLocation = (
  location: DecodedProtobufMessage<typeof LOCATION>,
  refusedFields: RefusedStateField[],
): LocationValue => ({
  locations: location.locations.map(mapNamedId),
  jurisdiction:
    location.jurisdiction === null
      ? null
      : checkStatePart(
          gameNamedIdSchema,
          mapNamedId(location.jurisdiction),
          CapabilityId.Location,
          ["value", "jurisdiction"],
          refusedFields,
        ),
  is_armistice_zone: isFlagOn(location.isArmisticeZone),
});

const mapDebugInfo = (
  debugInfo: DecodedProtobufMessage<typeof DEBUG_INFO>,
): GameDebugInfo => ({
  frames_per_second: debugInfo.framesPerSecond,
  frame_time_milliseconds: debugInfo.frameTime,
  video_memory_used: debugInfo.videoMemory?.used ?? 0,
  video_memory_budget: debugInfo.videoMemory?.budget ?? 0,
  ping_milliseconds: debugInfo.network?.ping ?? 0,
  server_frames_per_second: debugInfo.server?.framesPerSecond ?? 0,
  // The schema refuses a time above `Number.MAX_SAFE_INTEGER`
  universe_time: Number(debugInfo.universeTime),
  shard: toNullableText(debugInfo.shard),
});

const mapGameSession = (
  game: DecodedProtobufMessage<typeof GAME>,
  refusedFields: RefusedStateField[],
): GameSessionValue => ({
  state: game.state,
  game_mode: toNullableText(game.gameMode),
  debug:
    game.debugInfo === null
      ? null
      : checkStatePart(
          gameDebugInfoSchema,
          mapDebugInfo(game.debugInfo),
          CapabilityId.GameSession,
          ["value", "debug"],
          refusedFields,
        ),
});

/**
 * The values of one frame:
 *
 * - Without the part of the player (for example in the main menu): no
 *   `player_status`, no `wallet_balance` and no `location`. The part of the
 *   player has the vitals, the state and the surroundings.
 * - Without the vitals, or with a maximum health of 0: `vitals` is null.
 * - Without the state of the player: no `wallet_balance`.
 * - Without the location of the state (for example while the game loads): no
 *   `location`.
 * - Without the part of the game: no `game_session`.
 *
 * A field of a part (`vitals`, `vehicle`, `weapons` and `tracked_contract`
 * of `player_status`, `jurisdiction` of `location` and `debug` of
 * `game_session`) outside of its schema makes only its part null. The other
 * parts stay.
 */
const deriveStateValues = (frame: Uint8Array): DerivedStateValues => {
  const { vehicle, weapons, player, game } = decodeProtobufMessage(
    TELEMETRY_FRAME,
    frame,
  );

  const refusedFields: RefusedStateField[] = [];
  const values: StateValue[] = [];
  let trackedContract = TrackedContractInFrame.None;

  if (player !== null) {
    const vitals =
      player.vitals !== null && (player.vitals.health?.maximum ?? 0) > 0
        ? player.vitals
        : null;
    const crewRole = player.state?.crewRole ?? 0;
    const contract = player.state?.trackedContract ?? null;
    trackedContract = getTrackedContractInFrame(contract);

    values.push({
      capability_id: CapabilityId.PlayerStatus,
      capability_version: 2,
      value: {
        vitals:
          vitals === null
            ? null
            : checkStatePart(
                playerVitalsSchema,
                mapPlayerVitals(player, vitals),
                CapabilityId.PlayerStatus,
                ["value", "vitals"],
                refusedFields,
              ),
        vehicle:
          vehicle === null
            ? null
            : checkStatePart(
                vehicleStatusSchema,
                mapVehicle(vehicle, weapons, crewRole),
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
          contract?.details === null || contract?.details === undefined
            ? null
            : checkStatePart(
                trackedContractSchema,
                mapContractDetails(contract.details),
                CapabilityId.PlayerStatus,
                ["value", "tracked_contract"],
                refusedFields,
              ),
      },
    });

    if (player.state !== null) {
      values.push({
        capability_id: CapabilityId.WalletBalance,
        capability_version: 1,
        // The schema refuses a balance above `Number.MAX_SAFE_INTEGER`
        value: { balance: Number(player.state.walletBalance) },
      });

      if (player.state.location !== null)
        values.push({
          capability_id: CapabilityId.Location,
          capability_version: 1,
          value: mapLocation(player.state.location, refusedFields),
        });
    }
  }

  if (game !== null)
    values.push({
      capability_id: CapabilityId.GameSession,
      capability_version: 1,
      value: mapGameSession(game, refusedFields),
    });

  return { values, refusedFields, trackedContract };
};

export const GRPC_FRAME_MAPPING_V2: GrpcFrameMapping = {
  version: 2,
  packedFloatPaths: PACKED_FLOAT_PATHS,
  fieldLabels: FIELD_LABELS,
  deriveStateValues,
};
