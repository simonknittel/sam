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

/**
 * What a frame tells about the tracked contract of `player_status`. The game
 * sends the details of a tracked contract in one frame only: the next frames
 * tell only that the player tracks a contract. Thus the relay keeps the last
 * details of each runtime, and fills them into the values of the next frames
 * (see `publishGrpcFrames()` of the application package).
 */
export enum TrackedContractInFrame {
  /**
   * The player tracks no contract, or the frame has no part of the player
   * (for example in the main menu): the relay forgets the details
   */
  None = "none",
  /**
   * The frame has the details. `tracked_contract` of `player_status` has
   * them, or is null when its schema refused them.
   */
  Details = "details",
  /**
   * The player tracks a contract, but the frame has no details.
   * `tracked_contract` of `player_status` is null: the relay fills in the
   * last details of the runtime.
   */
  WithoutDetails = "without_details",
}

export interface DerivedStateValues {
  /**
   * A maximum of one value for each capability, before the check of the
   * schemas of the capabilities
   */
  readonly values: readonly StateValue[];
  /** The fields of the parts that the mapping removed (see `checkStatePart`) */
  readonly refusedFields: readonly RefusedStateField[];
  readonly trackedContract: TrackedContractInFrame;
}

/**
 * The place of a field of the field map in the value of a state, for example
 * `vehicle.name` of `player_status` for `3.2.1`
 */
export interface GrpcFrameFieldLabel {
  readonly capabilityId: StateCapabilityId;
  /**
   * The JSON path in the value, as the Game Telemetry Inspector shows it.
   * `[]` stands for the index of a repeated field, for example
   * `weapons.weapons[].name`.
   */
  readonly path: string;
}

export interface GrpcFrameMapping {
  /**
   * Each derived value records it. A released version does not change: a
   * change of the fields or of the rules is a new version.
   */
  readonly version: number;
  /**
   * The paths of the field map whose bytes are packed floats, for example
   * `3.2.10.2`. A reader without definitions cannot tell them from a text or
   * a message (see `readRawFrameFields()`).
   */
  readonly packedFloatPaths: readonly string[];
  /**
   * The fields of the field map (paths without the indexes, for example
   * `4.4.1`) that a state contains. The other fields have no known place.
   */
  readonly fieldLabels: Readonly<Record<string, GrpcFrameFieldLabel>>;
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
