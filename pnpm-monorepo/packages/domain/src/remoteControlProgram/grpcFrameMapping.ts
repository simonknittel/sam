import type * as z from "zod";
import type { StateCapabilityId } from "./catalog.js";
import type { StateValue } from "./stateValues.js";

/**
 * The contract of one mapping of the gRPC frames (see `grpcFrameMappings.ts`
 * for the registry of the mappings)
 */

/** A field of a derived value that its schema refuses */
export interface RefusedStateField {
  readonly capabilityId: StateCapabilityId;
  /**
   * The path of the field in the state value, for example
   * `value.vitals.heart_rate`. It contains no value.
   */
  readonly field: string;
}

export interface DerivedStateValues {
  /**
   * A maximum of one value for each capability, before the check of the
   * schemas of the capabilities
   */
  readonly values: readonly StateValue[];
  /** The fields of the parts that the mapping removed (see `checkStatePart`) */
  readonly refusedFields: readonly RefusedStateField[];
}

export interface GrpcFrameMapping {
  /**
   * Each derived value records it. A released version does not change: a
   * change of the fields or of the rules is a new version.
   */
  readonly version: number;
  /**
   * The values of the states of one frame. Throws an error when the frame
   * does not decode. The message of the error contains no value of the frame.
   */
  readonly deriveStateValues: (frame: Uint8Array) => DerivedStateValues;
}

/**
 * Checks a derived value, or a part of it, with its schema. Gives the value
 * that the schema accepts, or null. For null, it adds the first refused field
 * to `refusedFields`.
 *
 * @param path The path of the value in the state value, for example
 *   `["value", "vitals"]` for the vitals of `player_status`
 */
export const checkStatePart = <Value>(
  schema: z.ZodType<Value>,
  value: unknown,
  capabilityId: StateCapabilityId,
  path: readonly string[],
  refusedFields: RefusedStateField[],
) => {
  const result = schema.safeParse(value);
  if (result.success) return result.data;

  refusedFields.push({
    capabilityId,
    field: [...path, ...(result.error.issues[0]?.path ?? [])]
      .map(String)
      .join("."),
  });
  return null;
};
