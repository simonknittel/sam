import type { StateCapabilityId } from "./catalog.js";
import { GRPC_FRAME_MAPPING_V1 } from "./grpcFrameMappingV1.js";
import { gameVersionSchema } from "./logFileHeader.js";
import { type StateValue, stateValueSchema } from "./stateValues.js";

/**
 * The mappings of the frames of the gRPC interface to the values of the
 * states. The desktop companion uploads the frames without a change
 * (`grpc_frames` of the protocol), and the relay derives the values with the
 * mapping of the game version of the frames. The game has no reflection, and
 * the fields can change with each build. Thus each mapping comes from our
 * own recordings of a build (see the field map in
 * `docs/remote-control-program/grpc-interface.md`), and never from community
 * definitions of the interface.
 */

export interface GrpcFrameMapping {
  /**
   * Each derived value records it. A released version does not change: a
   * change of the fields or of the rules is a new version.
   */
  readonly version: number;
  /**
   * The values of the states of one frame, a maximum of one for each
   * capability, before the check of their schemas. Throws an error when the
   * frame does not decode. The message of the error contains no value of the
   * frame.
   */
  readonly deriveStateValues: (frame: Uint8Array) => readonly StateValue[];
}

export interface GrpcFrameMappingEntry {
  /**
   * The lowest game version of the entry, for example `4.10`. Usually only
   * the first two or three parts: the fourth part of a game version does not
   * increase from one version to the next (for example `4.10.201.48085` and
   * `5.0.202.10025`).
   */
  readonly startVersion: string;
  /**
   * Null: no mapping. The builds from the start version give no values of
   * the states, until an entry with a higher start version.
   */
  readonly mapping: GrpcFrameMapping | null;
}

/**
 * In the order of the start versions. A build uses the entry with the highest
 * start version that is not higher than the game version of the build. Thus
 * a later build (also of a different game environment) uses the newest
 * mapping until a new entry starts.
 */
export const GRPC_FRAME_MAPPING_REGISTRY: readonly GrpcFrameMappingEntry[] = [
  { startVersion: "4.10", mapping: GRPC_FRAME_MAPPING_V1 },
];

/**
 * Compares two valid game versions part by part as numbers: `4.9` is lower
 * than `4.10`. An absent part is 0: `4.10` is equal to `4.10.0`. Negative:
 * the first version is lower. Positive: the first version is higher.
 */
export const compareGameVersions = (
  firstVersion: string,
  secondVersion: string,
) => {
  const firstParts = firstVersion.split(".").map(BigInt);
  const secondParts = secondVersion.split(".").map(BigInt);

  for (
    let index = 0;
    index < Math.max(firstParts.length, secondParts.length);
    index += 1
  ) {
    const difference = (firstParts[index] ?? 0n) - (secondParts[index] ?? 0n);
    if (difference !== 0n) return difference < 0n ? -1 : 1;
  }
  return 0;
};

/**
 * The mapping of the frames of a build. Null when the relay derives no
 * values: without a valid game version, below the start version of the first
 * entry, or in an entry without a mapping.
 */
export const findGrpcFrameMapping = (
  gameVersion: string | null,
  registry = GRPC_FRAME_MAPPING_REGISTRY,
) => {
  if (gameVersion === null || !gameVersionSchema.safeParse(gameVersion).success)
    return null;

  const entry = registry.findLast(
    ({ startVersion }) => compareGameVersions(startVersion, gameVersion) <= 0,
  );
  return entry?.mapping ?? null;
};

/** A derived value that the schema of its capability refuses */
export interface RefusedStateValue {
  readonly capabilityId: StateCapabilityId;
  /**
   * The path of the first field that the schema refuses, for example
   * `value.vitals.heart_rate`. It contains no value.
   */
  readonly field: string;
}

export type GrpcFrameMappingResult =
  | {
      readonly success: true;
      /** The values in the ranges of their schemas */
      readonly values: StateValue[];
      readonly refusedValues: RefusedStateValue[];
    }
  | {
      readonly success: false;
      /** Why the frame does not decode. It contains no value of the frame. */
      readonly reason: string;
    };

/**
 * Derives the values of the states of one frame. A derived value that the
 * schema of its capability refuses gives no value of the capability. For
 * example, a heart rate far above the range gives no `player_status`, also
 * with a valid vehicle.
 */
export const mapGrpcFrame = (
  mapping: GrpcFrameMapping,
  frame: Uint8Array,
): GrpcFrameMappingResult => {
  let derivedValues: readonly StateValue[];
  try {
    derivedValues = mapping.deriveStateValues(frame);
  } catch (error) {
    return {
      success: false,
      reason: error instanceof Error ? error.message : "Unknown error",
    };
  }

  const values: StateValue[] = [];
  const refusedValues: RefusedStateValue[] = [];
  for (const derivedValue of derivedValues) {
    const result = stateValueSchema.safeParse(derivedValue);
    if (result.success) values.push(result.data);
    else
      refusedValues.push({
        capabilityId: derivedValue.capability_id,
        field: result.error.issues[0]?.path.map(String).join(".") ?? "",
      });
  }
  return { success: true, values, refusedValues };
};
