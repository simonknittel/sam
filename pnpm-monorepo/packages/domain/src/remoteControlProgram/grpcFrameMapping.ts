import type * as z from "zod";
import type { StateCapabilityId } from "./catalog.js";
import type { ProtobufMessageDefinition } from "./protobufWireFormat.js";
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
 * sends the details of a tracked contract once for each revision of the
 * contract: the next frames tell only that the player tracks a contract, and
 * its revision. Thus the relay keeps the last details of each runtime, and
 * fills them into the values of the next frames (see `publishGrpcFrames()`
 * of the application package). The details of an older revision stay until
 * the details of the new revision arrive, like in the SDK of the game.
 */
export enum TrackedContractInFrame {
  /**
   * The player tracks no contract (no tracked contract, or the revision 0),
   * or the frame has no part of the player (for example in the main menu):
   * the relay forgets the details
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
  /**
   * The last life event of the frame (a value of `LIFE_EVENT_TYPES`), or
   * null. The game sends each event in one frame only, thus the relay keeps
   * the last one of each runtime, and fills it into `last_life_event` of
   * `player_status` (see `publishGrpcFrames()` of the application package).
   * The mapping always gives null in `last_life_event`.
   */
  readonly lifeEvent: number | null;
  /**
   * The frame has the part of the player. False in the main menu and while
   * the game loads: the relay forgets the last life event.
   */
  readonly hasPlayer: boolean;
}

/**
 * The place of a field of the frame in the value of a state, for example
 * `vehicle.name` of `player_status` for `vehicle.state.name` (3.2.1)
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
   * The definition of the frames of the game version, with the official
   * names of the fields. The raw frames use it for the names and the types
   * of the fields (see `readRawFrameFields()`).
   */
  readonly frameDefinition: ProtobufMessageDefinition;
  /**
   * The fields of the frame by their official names (without the indexes,
   * for example `weapons.weapons.name`) that a state contains. The other
   * fields have no place in the states.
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
