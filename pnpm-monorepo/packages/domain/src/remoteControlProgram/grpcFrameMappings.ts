import {
  checkStatePart,
  type DerivedStateValues,
  type GrpcFrameMapping,
  type RefusedStateField,
  type TrackedContractInFrame,
} from "./grpcFrameMapping.js";
import { GRPC_FRAME_MAPPING_V3 } from "./grpcFrameMappingV3.js";
import { gameVersionSchema } from "./logFileHeader.js";
import { type StateValue, stateValueSchema } from "./stateValues.js";

export {
  TrackedContractInFrame,
  type DerivedStateValues,
  type GrpcFrameFieldLabel,
  type GrpcFrameMapping,
  type RefusedStateField,
} from "./grpcFrameMapping.js";

/**
 * The registry of the mappings of the gRPC frames to the values of the
 * states, and the selection by the game version (see "Field mappings of the
 * gRPC frames" of `docs/architecture/remote-control-program/README.md`)
 */

export interface GrpcFrameMappingEntry {
  /** The lowest game version of the entry, for example `4.10` */
  readonly startVersion: string;
  /** Null: the entry "none", which gives no values of the states */
  readonly mapping: GrpcFrameMapping | null;
}

/**
 * In the order of the start versions. Mapping version 1 (start version
 * `4.10`, the field map of LIVE 4.10.3) is retired: it derived
 * `player_status` version 1, which the relay no longer accepts (decision
 * 56). Its entry is "none", thus the frames of LIVE 4.10.3 give no values of
 * the states. Mapping version 3 replaced version 2 for the start version
 * `5.0`: version 2 derived `player_status` version 2. The code of both
 * retired mappings is in the Git history.
 */
export const GRPC_FRAME_MAPPING_REGISTRY: readonly GrpcFrameMappingEntry[] = [
  { startVersion: "4.10", mapping: null },
  { startVersion: "5.0", mapping: GRPC_FRAME_MAPPING_V3 },
];

/**
 * Compares two valid game versions part by part as numbers. An absent part is
 * 0. Negative: the first version is lower. Positive: the first version is
 * higher.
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

/** The mapping of the game version. Null when the relay derives no values. */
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

export type GrpcFrameMappingResult =
  | {
      readonly success: true;
      /** The values in the ranges of their schemas */
      readonly values: StateValue[];
      /**
       * The fields that the schemas refused. The part or the value of each
       * field is not in `values`.
       */
      readonly refusedFields: RefusedStateField[];
      /** What the frame tells about the tracked contract of `player_status` */
      readonly trackedContract: TrackedContractInFrame;
      /** The last life event of the frame (see `DerivedStateValues`) */
      readonly lifeEvent: number | null;
      /** The frame has the part of the player (see `DerivedStateValues`) */
      readonly hasPlayer: boolean;
    }
  | {
      readonly success: false;
      /** Why the frame does not decode. It contains no value of the frame. */
      readonly reason: string;
    };

/**
 * Derives the values of the states of one frame. A value that the schema of
 * its capability refuses gives no value of the capability.
 */
export const mapGrpcFrame = (
  mapping: GrpcFrameMapping,
  frame: Uint8Array,
): GrpcFrameMappingResult => {
  let derived: DerivedStateValues;
  try {
    derived = mapping.deriveStateValues(frame);
  } catch (error) {
    return {
      success: false,
      reason: error instanceof Error ? error.message : "Unknown error",
    };
  }

  const refusedFields = [...derived.refusedFields];
  const values = derived.values.flatMap((derivedValue) => {
    const value = checkStatePart(
      stateValueSchema,
      derivedValue,
      derivedValue.capability_id,
      [],
      refusedFields,
    );
    return value === null ? [] : [value];
  });
  return {
    success: true,
    values,
    refusedFields,
    trackedContract: derived.trackedContract,
    lifeEvent: derived.lifeEvent,
    hasPlayer: derived.hasPlayer,
  };
};
