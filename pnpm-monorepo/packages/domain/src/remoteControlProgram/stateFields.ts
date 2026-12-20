import * as z from "zod";
import { CapabilityId, type StateCapabilityId } from "./catalog.js";

/**
 * The fields of the values of the states (see `stateValues.ts`), with their
 * JSON paths, for example `vehicle.quantum_travel.state` or
 * `locations[0].id`. The history of the states has one series for each field
 * (see "History" of `docs/architecture/remote-control-program/README.md`).
 */

export enum StateFieldKind {
  /** A quantity that changes all the time, for example the speed */
  Measurement = "measurement",
  /** A quantity that changes in steps, for example the decoys or the balance */
  Count = "count",
  /** A raw enum value of the game, for example the master mode */
  Code = "code",
  Flag = "flag",
  Text = "text",
  /** A moment: milliseconds since the Unix epoch, or an ISO 8601 text */
  Time = "time",
  /** A clock of the game. It always changes, thus it has no history. */
  Clock = "clock",
}

export interface StateFieldDefinition {
  readonly kind: StateFieldKind;
  /**
   * The minimum time between two rows of the history of the field. 0 stores
   * each change. Null stores no history. A change from or to "no value" is
   * always stored.
   */
  readonly historyIntervalMilliseconds: number | null;
  /**
   * The field with the time of the event that this field describes. A
   * different time is a new event, thus the history gets a row also when the
   * value is the same (for example the player died two times).
   */
  readonly eventTimeFieldPath?: string;
}

const MEASUREMENT: StateFieldDefinition = {
  kind: StateFieldKind.Measurement,
  historyIntervalMilliseconds: 1_000,
};

/** The debug info of the game changes once each second, and is less important */
const DEBUG_MEASUREMENT: StateFieldDefinition = {
  kind: StateFieldKind.Measurement,
  historyIntervalMilliseconds: 10_000,
};

const COUNT: StateFieldDefinition = {
  kind: StateFieldKind.Count,
  historyIntervalMilliseconds: 0,
};

const CODE: StateFieldDefinition = {
  kind: StateFieldKind.Code,
  historyIntervalMilliseconds: 0,
};

const FLAG: StateFieldDefinition = {
  kind: StateFieldKind.Flag,
  historyIntervalMilliseconds: 0,
};

const TEXT: StateFieldDefinition = {
  kind: StateFieldKind.Text,
  historyIntervalMilliseconds: 0,
};

const TIME: StateFieldDefinition = {
  kind: StateFieldKind.Time,
  historyIntervalMilliseconds: 0,
};

const CLOCK: StateFieldDefinition = {
  kind: StateFieldKind.Clock,
  historyIntervalMilliseconds: null,
};

type FieldDefinitions = Readonly<Record<string, StateFieldDefinition>>;

const prefixFields = (
  prefix: string,
  names: readonly string[],
  definition: StateFieldDefinition,
): FieldDefinitions =>
  Object.fromEntries(names.map((name) => [`${prefix}.${name}`, definition]));

/**
 * The fields of the current version of each state, in the order of the value.
 * `[]` stands for the index of an item of a list. A test compares the paths
 * with the schemas of the values, thus a new field needs an entry.
 */
export const STATE_FIELD_DEFINITIONS: Readonly<
  Record<StateCapabilityId, FieldDefinitions>
> = {
  [CapabilityId.PlayerStatus]: {
    ...prefixFields(
      "vitals",
      [
        "health.current",
        "health.maximum",
        "oxygen.current",
        "oxygen.maximum",
        "hunger.current",
        "hunger.maximum",
        "thirst.current",
        "thirst.maximum",
        "body_temperature",
        "heart_rate",
        "gravity",
        "pressure",
      ],
      MEASUREMENT,
    ),
    "vitals.intoxication_level": CODE,
    "vitals.locomotion": CODE,
    "vitals.crew_role": CODE,
    "vitals.seat_name": TEXT,
    "vitals.outside_temperature": MEASUREMENT,
    "vitals.has_breathable_air": FLAG,
    "vitals.ambient_radiation_rate": MEASUREMENT,
    "vitals.player_name": TEXT,
    "vitals.operator_mode": CODE,
    "vitals.crime_stat": COUNT,

    "vehicle.name": TEXT,
    "vehicle.class_name": TEXT,
    "vehicle.manufacturer": TEXT,
    "vehicle.type": CODE,
    "vehicle.speed": MEASUREMENT,
    "vehicle.vertical_speed": MEASUREMENT,
    "vehicle.heading": MEASUREMENT,
    "vehicle.hydrogen_fuel": MEASUREMENT,
    "vehicle.quantum_fuel": MEASUREMENT,
    "vehicle.boost.is_engaged": FLAG,
    "vehicle.boost.output": MEASUREMENT,
    "vehicle.boost.reserves": MEASUREMENT,
    "vehicle.boost.is_critical": FLAG,
    "vehicle.g_load": MEASUREMENT,
    "vehicle.g_load_peak": MEASUREMENT,
    "vehicle.altitude_above_ground": MEASUREMENT,
    "vehicle.altitude_above_sea_level": MEASUREMENT,
    "vehicle.atmospheric_density": MEASUREMENT,
    "vehicle.countermeasures.decoys": COUNT,
    "vehicle.countermeasures.noise": COUNT,
    ...prefixFields(
      "vehicle.power",
      [
        "main",
        "thrusters",
        "weapons",
        "shields",
        "coolers",
        "life_support",
        "gravity_generators",
        "sensors",
      ],
      FLAG,
    ),
    "vehicle.has_lights_on": FLAG,
    "vehicle.is_landed": FLAG,
    "vehicle.landing_gear": CODE,
    "vehicle.vtol": CODE,
    "vehicle.transformation": CODE,
    "vehicle.doors.open_state": CODE,
    "vehicle.doors.lock_state": CODE,
    ...prefixFields(
      "vehicle.annunciators",
      [
        "power",
        "weapons",
        "thrusters",
        "shields",
        "coolers",
        "quantum_drive",
        "radar",
        "proximity",
        "hit",
        "missile",
      ],
      CODE,
    ),
    "vehicle.master_mode.mode": CODE,
    "vehicle.master_mode.is_spooled": FLAG,
    "vehicle.shields.total": MEASUREMENT,
    "vehicle.shields.faces[]": MEASUREMENT,
    "vehicle.hull_health": MEASUREMENT,
    ...prefixFields(
      "vehicle.flight_settings",
      [
        "coupled",
        "esp",
        "gravity_compensation",
        "g_safe",
        "cruise_control",
        "speed_limiter",
        "proximity_assist",
        "landing_proximity_assist",
        "stability_assist",
        "ifcs_core",
        "wind_compensation",
        "command_behaviour",
      ].flatMap((setting) => [`${setting}.is_enabled`, `${setting}.is_active`]),
      FLAG,
    ),
    ...prefixFields(
      "vehicle.flight_settings",
      [
        "has_spacebrake_boost",
        "has_g_safe_off_while_boosting",
        "has_advanced_hud_scm",
        "has_advanced_hud_nav",
        "has_advanced_hud_labels",
        "has_course_prediction",
        "has_light_amplification",
      ],
      FLAG,
    ),
    "vehicle.quantum_travel.state": CODE,
    "vehicle.quantum_travel.spool": MEASUREMENT,
    "vehicle.quantum_travel.calibration": MEASUREMENT,
    "vehicle.quantum_travel.destination.id": TEXT,
    "vehicle.quantum_travel.destination.name": TEXT,
    "vehicle.quantum_travel.time_to_arrival_seconds": MEASUREMENT,
    "vehicle.quantum_travel.distance_meters": MEASUREMENT,

    ...prefixFields(
      "weapons.settings",
      [
        "is_gimbal_locked",
        "has_staggered_fire",
        "has_pip_lag",
        "has_pip_single",
        "has_pip_fade",
        "has_precision_lines",
        "has_magnified_ui",
        "has_fallback_convergence_distance",
      ],
      FLAG,
    ),
    // The number of a preset, not a quantity
    "weapons.preset_index": CODE,
    "weapons.preset_name": TEXT,
    "weapons.weapons[].name": TEXT,
    "weapons.weapons[].is_powered": FLAG,
    "weapons.weapons[].is_ready": FLAG,
    "weapons.weapons[].is_in_preset": FLAG,

    "tracked_contract.id": TEXT,
    "tracked_contract.title": TEXT,
    "tracked_contract.giver": TEXT,
    "tracked_contract.objective": TEXT,
    "tracked_contract.objectives_completed": COUNT,
    "tracked_contract.objectives_total": COUNT,
    "tracked_contract.ends_at": TIME,

    "last_life_event.type": {
      ...CODE,
      eventTimeFieldPath: "last_life_event.occurred_at",
    },
    "last_life_event.occurred_at": TIME,
  },
  [CapabilityId.WalletBalance]: { balance: COUNT },
  [CapabilityId.Location]: {
    "locations[].id": TEXT,
    "locations[].name": TEXT,
    "jurisdiction.id": TEXT,
    "jurisdiction.name": TEXT,
    is_armistice_zone: FLAG,
  },
  [CapabilityId.GameSession]: {
    state: CODE,
    game_mode: TEXT,
    ...prefixFields(
      "debug",
      [
        "frames_per_second",
        "frame_time_milliseconds",
        "video_memory_used",
        "video_memory_budget",
        "ping_milliseconds",
        "server_frames_per_second",
      ],
      DEBUG_MEASUREMENT,
    ),
    "debug.universe_time": CLOCK,
    "debug.shard": TEXT,
  },
};

const LIST_INDEX_PATTERN = /\[\d{1,3}\]/g;

/**
 * The path of a field in `STATE_FIELD_DEFINITIONS`, for example
 * `locations[].id` for `locations[0].id`. Undefined for a path that is not a
 * field of the current version.
 */
export const getStateFieldDefinitionPath = (
  capabilityId: StateCapabilityId,
  path: string,
): string | undefined => {
  const pathOfDefinition = path.replaceAll(LIST_INDEX_PATTERN, "[]");
  // The template of a list item itself is not a field
  return !path.includes("[]") &&
    Object.hasOwn(STATE_FIELD_DEFINITIONS[capabilityId], pathOfDefinition)
    ? pathOfDefinition
    : undefined;
};

/**
 * The definition of a field with its path, for example `locations[0].id`.
 * Undefined for a path that is not a field of the current version.
 */
export const getStateFieldDefinition = (
  capabilityId: StateCapabilityId,
  path: string,
): StateFieldDefinition | undefined => {
  const pathOfDefinition = getStateFieldDefinitionPath(capabilityId, path);
  return pathOfDefinition === undefined
    ? undefined
    : STATE_FIELD_DEFINITIONS[capabilityId][pathOfDefinition];
};

/** True for a field whose changes the relay stores */
export const hasStateFieldHistory = (
  capabilityId: StateCapabilityId,
  path: string,
) => {
  const definition = getStateFieldDefinition(capabilityId, path);
  return (
    definition !== undefined && definition.historyIntervalMilliseconds !== null
  );
};

/** Far above the longest path of a field */
const MAXIMUM_STATE_FIELD_PATH_LENGTH = 128;

/** The text only. `hasStateFieldHistory()` tells if the state has the field. */
export const stateFieldPathSchema = z
  .string()
  .min(1)
  .max(MAXIMUM_STATE_FIELD_PATH_LENGTH);

export type StateFieldScalar = string | number | boolean;

export enum StateFieldContentKind {
  /** The game gives no value for the field, or for the part of the value */
  Null = "null",
  /** A list or an object without entries */
  Empty = "empty",
  Scalar = "scalar",
}

export type StateFieldContent =
  | { readonly kind: StateFieldContentKind.Null | StateFieldContentKind.Empty }
  | {
      readonly kind: StateFieldContentKind.Scalar;
      readonly value: StateFieldScalar;
    };

/** One field of the value of a state, or an empty part of the value */
export interface StateFieldEntry {
  readonly path: string;
  readonly content: StateFieldContent;
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The fields of the value of a state with their paths, in the order of the
 * value. It walks the value and knows no field, thus it also gives a field
 * without a definition.
 */
export const listStateFieldEntries = (value: unknown): StateFieldEntry[] => {
  const entries: StateFieldEntry[] = [];

  const walk = (path: string, part: unknown) => {
    if (part === null || part === undefined) {
      entries.push({ path, content: { kind: StateFieldContentKind.Null } });
      return;
    }

    if (Array.isArray(part)) {
      if (part.length === 0)
        entries.push({ path, content: { kind: StateFieldContentKind.Empty } });
      part.forEach((item, index) => walk(`${path}[${index}]`, item));
      return;
    }

    if (isRecord(part)) {
      const items = Object.entries(part);
      if (items.length === 0)
        entries.push({ path, content: { kind: StateFieldContentKind.Empty } });
      for (const [key, item] of items)
        walk(path === "" ? key : `${path}.${key}`, item);
      return;
    }

    if (
      typeof part === "string" ||
      typeof part === "number" ||
      typeof part === "boolean"
    ) {
      entries.push({
        path,
        content: { kind: StateFieldContentKind.Scalar, value: part },
      });
      return;
    }

    throw new Error(`The field ${path} is not a JSON value`);
  };

  walk("", value);
  return entries;
};

/**
 * The paths of the fields below an empty part of a value, for example the
 * fields of `vehicle` when the player sits in no vehicle. A list gives its
 * own path, because the number of its items is not known. Empty when the path
 * is a field.
 */
export const listStateFieldPathsBelow = (
  capabilityId: StateCapabilityId,
  partPath: string,
): string[] => {
  const prefix = partPath === "" ? "" : `${partPath}.`;
  const paths = Object.keys(STATE_FIELD_DEFINITIONS[capabilityId])
    .filter((path) => path.startsWith(prefix))
    .map((path) => path.split("[]")[0] ?? path);

  return Array.from(new Set(paths));
};
