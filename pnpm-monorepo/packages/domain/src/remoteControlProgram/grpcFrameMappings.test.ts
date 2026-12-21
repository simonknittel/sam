import { describe, expect, test } from "vitest";
import { CapabilityId } from "./catalog.js";
import { GRPC_FRAME_MAPPING_V4 } from "./grpcFrameMappingV4.js";
import {
  compareGameVersions,
  findGrpcFrameMapping,
  GRPC_FRAME_MAPPING_REGISTRY,
  TrackedContractInFrame,
  type GrpcFrameMapping,
} from "./grpcFrameMappings.js";
import { gameVersionSchema } from "./logFileHeader.js";

const createMapping = (version: number): GrpcFrameMapping => ({
  version,
  frameDefinition: GRPC_FRAME_MAPPING_V4.frameDefinition,
  fieldSources: {
    [CapabilityId.PlayerStatus]: {},
    [CapabilityId.WalletBalance]: {},
    [CapabilityId.Location]: {},
    [CapabilityId.GameSession]: {},
  },
  deriveStateValues: () => ({
    values: [],
    refusedFields: [],
    trackedContract: TrackedContractInFrame.None,
    lifeEvent: null,
    hasPlayer: false,
  }),
});

describe("findGrpcFrameMapping", () => {
  const firstMapping = createMapping(1);
  const secondMapping = createMapping(2);
  const registry = [
    { startVersion: "4.10", mapping: firstMapping },
    { startVersion: "5.0", mapping: null },
    { startVersion: "5.0.300", mapping: secondMapping },
  ];

  test.each([
    {
      description: "a later build uses the newest mapping",
      gameVersion: "4.10.201.48085",
      mapping: firstMapping,
    },
    {
      description: "the start version itself uses its mapping",
      gameVersion: "4.10",
      mapping: firstMapping,
    },
    {
      description: "the parts are numbers: 4.9 is lower than 4.10",
      gameVersion: "4.9.999.99999",
      mapping: null,
    },
    {
      description: "an entry without a mapping gives no mapping",
      gameVersion: "5.0.202.10025",
      mapping: null,
    },
    {
      description: "a newer entry after an entry without a mapping",
      gameVersion: "5.0.300.1",
      mapping: secondMapping,
    },
    {
      description: "the parts are numbers: 10.0 is higher than 5.0",
      gameVersion: "10.0",
      mapping: secondMapping,
    },
    {
      description: "no game version gives no mapping",
      gameVersion: null,
      mapping: null,
    },
    {
      description: "a game version that is not valid gives no mapping",
      gameVersion: "4.10.3-live",
      mapping: null,
    },
  ])("$description", ({ gameVersion, mapping }) => {
    expect(findGrpcFrameMapping(gameVersion, registry)).toBe(mapping);
  });
});

test.each([
  {
    description: "the PTU 5.0 uses mapping version 4",
    gameVersion: "5.0.202.10025",
    mapping: GRPC_FRAME_MAPPING_V4,
  },
  {
    description: "a later version uses mapping version 4",
    gameVersion: "5.1.0.1",
    mapping: GRPC_FRAME_MAPPING_V4,
  },
])("the registry: $description", ({ gameVersion, mapping }) => {
  expect(findGrpcFrameMapping(gameVersion)).toBe(mapping);
});

test("compareGameVersions compares the parts as numbers, and an absent part is 0", () => {
  expect(compareGameVersions("4.9", "4.10")).toBeLessThan(0);
  expect(compareGameVersions("4.10.0", "4.10")).toBe(0);
  expect(compareGameVersions("4.10.201.48085", "4.10")).toBeGreaterThan(0);
  expect(compareGameVersions("5.0.202.10025", "4.10.201.48085")).toBe(1);
  expect(compareGameVersions("4.010", "4.10")).toBe(0);
});

test("the entries of the registry have valid start versions in ascending order and unique mapping versions", () => {
  const startVersions = GRPC_FRAME_MAPPING_REGISTRY.map(
    ({ startVersion }) => startVersion,
  );
  for (const startVersion of startVersions)
    expect(gameVersionSchema.parse(startVersion)).toBe(startVersion);
  expect(startVersions).toEqual(startVersions.toSorted(compareGameVersions));
  expect(new Set(startVersions).size).toBe(startVersions.length);

  const mappingVersions = GRPC_FRAME_MAPPING_REGISTRY.flatMap(({ mapping }) =>
    mapping ? [mapping.version] : [],
  );
  expect(new Set(mappingVersions).size).toBe(mappingVersions.length);
});
