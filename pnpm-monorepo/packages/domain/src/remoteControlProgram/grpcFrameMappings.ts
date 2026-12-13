import {
  checkStatePart,
  type DerivedStateValues,
  type GrpcFrameMapping,
  type RefusedStateField,
} from "./grpcFrameMapping.js";
import { GRPC_FRAME_MAPPING_V1 } from "./grpcFrameMappingV1.js";
import { gameVersionSchema } from "./logFileHeader.js";
import { type StateValue, stateValueSchema } from "./stateValues.js";

export type {
  DerivedStateValues,
  GrpcFrameMapping,
  RefusedStateField,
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

/** In the order of the start versions */
export const GRPC_FRAME_MAPPING_REGISTRY: readonly GrpcFrameMappingEntry[] = [
  { startVersion: "4.10", mapping: GRPC_FRAME_MAPPING_V1 },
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
  return { success: true, values, refusedFields };
};
