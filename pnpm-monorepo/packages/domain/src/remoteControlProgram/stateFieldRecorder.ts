import { STATE_CAPABILITY_IDS, type StateCapabilityId } from "./catalog.js";
import {
  getStateFieldDefinition,
  listStateFieldEntries,
  StateFieldContentKind,
  type StateFieldDefinition,
  type StateFieldScalar,
} from "./stateFields.js";
import type { StateValue } from "./stateValues.js";

/** One row of the history of the fields */
export interface StateFieldChange {
  readonly capabilityId: StateCapabilityId;
  readonly fieldPath: string;
  readonly observedAt: Date;
  /** Null: the game gives no value any more */
  readonly value: StateFieldScalar | null;
  /** The value at the start of the period, not a change in the period */
  readonly isPeriodStart: boolean;
}

/** The last row of a field */
interface RecordedField {
  readonly value: StateFieldScalar | null;
  readonly observedAt: Date;
}

/**
 * The definitions by the path with the indexes of the list items, because
 * the recorder needs each definition for each frame. The limits of the lists
 * in the schemas bound the number of the paths.
 */
const definitionsByPath = new Map<
  StateCapabilityId,
  Map<string, StateFieldDefinition | undefined>
>();

const getDefinition = (capabilityId: StateCapabilityId, path: string) => {
  let definitions = definitionsByPath.get(capabilityId);
  if (!definitions) {
    definitions = new Map();
    definitionsByPath.set(capabilityId, definitions);
  }
  if (!definitions.has(path))
    definitions.set(path, getStateFieldDefinition(capabilityId, path));

  return definitions.get(path);
};

/** The scalar values of the fields of a state, by their paths */
const getFieldValues = (stateValue: StateValue["value"] | null) => {
  const values = new Map<string, StateFieldScalar>();
  for (const { path, content } of listStateFieldEntries(stateValue))
    if (content.kind === StateFieldContentKind.Scalar)
      values.set(path, content.value);

  return values;
};

/**
 * Finds the rows of the history of the fields in the observations of one
 * period (see "History" of
 * `docs/architecture/remote-control-program/README.md`). It compares each
 * observation with the last row of each field, thus a slow change of a field
 * also gives a row. A value that a minimum time between two rows held back
 * gives its row at the next observation after this time.
 */
export class StateFieldRecorder {
  readonly #fieldsByCapability: Map<
    StateCapabilityId,
    Map<string, RecordedField>
  >;

  constructor(previous?: StateFieldRecorder) {
    this.#fieldsByCapability = new Map(
      Array.from(
        previous ? previous.#fieldsByCapability : [],
        ([capabilityId, fields]) => [capabilityId, new Map(fields)],
      ),
    );
  }

  /** An independent recorder that continues with the same last rows */
  copy() {
    return new StateFieldRecorder(this);
  }

  /**
   * The values of one observation give the rows of the fields that changed.
   * The observations must come in the order of their times.
   *
   * @param capabilityIds The states that the observation covers. A state of
   * them without a value has no value any more.
   */
  observe(
    stateValues: readonly StateValue[],
    observedAt: Date,
    capabilityIds: readonly StateCapabilityId[] = STATE_CAPABILITY_IDS,
  ): StateFieldChange[] {
    return capabilityIds.flatMap((capabilityId) =>
      this.observeFields(
        capabilityId,
        getFieldValues(
          stateValues.find(
            (stateValue) => stateValue.capability_id === capabilityId,
          )?.value ?? null,
        ),
        observedAt,
      ),
    );
  }

  /** Like `observe()`, for the values of the fields of one state by their paths */
  observeFields(
    capabilityId: StateCapabilityId,
    values: ReadonlyMap<string, StateFieldScalar>,
    observedAt: Date,
  ): StateFieldChange[] {
    const recordedFields = this.#fieldsByCapability.get(capabilityId);
    const isPeriodStart = recordedFields === undefined;
    const fields = recordedFields ?? new Map<string, RecordedField>();

    const changes: StateFieldChange[] = [];
    const addChange = (fieldPath: string, value: StateFieldScalar | null) =>
      changes.push({
        capabilityId,
        fieldPath,
        observedAt,
        value,
        isPeriodStart,
      });

    for (const [path, value] of values) {
      const definition = getDefinition(capabilityId, path);
      if (!definition || definition.historyIntervalMilliseconds === null)
        continue;

      const recorded = fields.get(path);
      if (!recorded || recorded.value === null) {
        addChange(path, value);
        continue;
      }

      const { eventTimeFieldPath } = definition;
      const isNewEvent =
        eventTimeFieldPath !== undefined &&
        values.get(eventTimeFieldPath) !==
          fields.get(eventTimeFieldPath)?.value;
      const isChanged =
        value !== recorded.value &&
        observedAt.getTime() - recorded.observedAt.getTime() >=
          definition.historyIntervalMilliseconds;
      if (isNewEvent || isChanged) addChange(path, value);
    }

    for (const [path, recorded] of fields)
      if (recorded.value !== null && !values.has(path)) addChange(path, null);

    for (const { fieldPath, value } of changes)
      fields.set(fieldPath, { value, observedAt });
    this.#fieldsByCapability.set(capabilityId, fields);

    return changes;
  }
}
