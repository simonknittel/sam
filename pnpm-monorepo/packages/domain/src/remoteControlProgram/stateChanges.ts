import type * as z from "zod";
import {
  currentStateSchema,
  type CurrentState,
  type CurrentStateChange,
} from "./stateValues.js";

/**
 * The changes between two states. Most values stay the same from one update
 * of the live lane to the next one, thus a viewer gets only the changed
 * fields (see "Delivery to the consumers" of
 * `docs/architecture/remote-control-program/README.md`).
 *
 * A change gives the new value at the path of a field, for example
 * `vehicle.speed` or `locations[0].id` (the paths of `stateFields.ts`). When
 * the structure changes, it gives the full part: an object or a list that
 * appears or disappears, or a list with a different length. `null` is a
 * usual value, thus this is not a JSON Merge Patch.
 */

type JsonValue = z.infer<ReturnType<typeof z.json>>;

type JsonRecord = Readonly<Record<string, unknown>>;

/** The path of the full value */
const ROOT_PATH = "";

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const hasSameKeys = (first: JsonRecord, second: JsonRecord) => {
  const keys = Object.keys(first);
  return (
    keys.length === Object.keys(second).length &&
    keys.every((key) => Object.hasOwn(second, key))
  );
};

const listChanges = (previousValue: unknown, nextValue: unknown) => {
  const changes: Record<string, JsonValue> = {};

  const walk = (path: string, previous: unknown, next: unknown) => {
    if (Object.is(previous, next)) return;

    if (
      Array.isArray(previous) &&
      Array.isArray(next) &&
      previous.length === next.length
    ) {
      next.forEach((item, index) =>
        walk(`${path}[${index}]`, previous[index], item),
      );
      return;
    }

    if (isRecord(previous) && isRecord(next) && hasSameKeys(previous, next)) {
      for (const [key, item] of Object.entries(next))
        walk(path === ROOT_PATH ? key : `${path}.${key}`, previous[key], item);
      return;
    }

    changes[path] = next as JsonValue;
  };

  walk(ROOT_PATH, previousValue, nextValue);
  return changes;
};

/**
 * The change from one state to the next one of the same owner and capability.
 * Null when the viewer needs the full state: the context is different (for
 * example another game environment), or the next state has no newer
 * observation, thus `base_observed_at` would not be clear.
 */
export const createCurrentStateChange = (
  base: CurrentState,
  next: CurrentState,
): CurrentStateChange | null => {
  if (
    base.owner_id !== next.owner_id ||
    base.capability_id !== next.capability_id ||
    base.capability_version !== next.capability_version ||
    base.connector_id !== next.connector_id ||
    base.game_environment !== next.game_environment ||
    base.game_build !== next.game_build ||
    Date.parse(next.observed_at) <= Date.parse(base.observed_at)
  )
    return null;

  return {
    owner_id: next.owner_id,
    capability_id: next.capability_id,
    base_observed_at: base.observed_at,
    observed_at: next.observed_at,
    received_at: next.received_at,
    changes: listChanges(base.value, next.value),
  };
};

/** The keys and the indexes of a path, for example `weapons[0].name` */
const PATH_PART_PATTERN = /[^.[\]]+/g;

/**
 * Gives a copy with the new value at the path. The parts beside the path stay
 * the same objects, thus a component can compare them by their identity.
 *
 * @throws Error when the value does not have the path
 */
const replaceAtPath = (
  value: unknown,
  [part, ...remainingParts]: readonly string[],
  newValue: JsonValue,
): unknown => {
  if (part === undefined) return newValue;

  if (Array.isArray(value)) {
    const index = Number(part);
    if (!(index in value)) throw new Error("The list has no such item");
    return value.with(
      index,
      replaceAtPath(value[index], remainingParts, newValue),
    );
  }

  if (!isRecord(value) || !Object.hasOwn(value, part))
    throw new Error("The value has no such field");
  return {
    ...value,
    [part]: replaceAtPath(value[part], remainingParts, newValue),
  };
};

/**
 * Applies a change to the last state that the viewer has. Null when the
 * change does not apply to this state, for example after a lost event: the
 * viewer then waits for the next full state
 * (`FULL_STATE_INTERVAL_MILLISECONDS`). The unchanged parts of the value stay
 * the same objects.
 */
export const applyCurrentStateChange = (
  base: CurrentState,
  change: CurrentStateChange,
): CurrentState | null => {
  if (
    base.owner_id !== change.owner_id ||
    base.capability_id !== change.capability_id ||
    base.observed_at !== change.base_observed_at
  )
    return null;

  let value: unknown = base.value;
  try {
    for (const [path, newValue] of Object.entries(change.changes))
      value = replaceAtPath(
        value,
        path.match(PATH_PART_PATTERN) ?? [],
        newValue,
      );
  } catch {
    return null;
  }

  const next = {
    ...base,
    observed_at: change.observed_at,
    received_at: change.received_at,
    value,
  };
  // The result of the schema is a copy, thus it would lose the identity of the unchanged parts
  return currentStateSchema.safeParse(next).success
    ? (next as CurrentState)
    : null;
};
