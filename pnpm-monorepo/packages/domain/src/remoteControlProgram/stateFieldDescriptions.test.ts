import { expect, test } from "vitest";
import { CapabilityId, STATE_CAPABILITY_IDS } from "./catalog.js";
import { GAME_TELEMETRY_DESCRIPTIONS } from "./gameTelemetryProto/descriptions.js";
import { GRPC_FRAME_MAPPING_REGISTRY } from "./grpcFrameMappings.js";
import {
  getRawFieldDescription,
  getStateFieldDescription,
  NEWEST_FIELD_SOURCES,
} from "./stateFieldDescriptions.js";
import { STATE_FIELD_DEFINITIONS } from "./stateFields.js";

test.each(
  GRPC_FRAME_MAPPING_REGISTRY.flatMap(({ mapping }) =>
    mapping ? [mapping] : [],
  ),
)(
  "mapping version $version names the official fields of each field of the states",
  ({ fieldSources }) => {
    for (const capabilityId of STATE_CAPABILITY_IDS) {
      const sources = fieldSources[capabilityId];
      expect(Object.keys(sources).toSorted()).toEqual(
        Object.keys(STATE_FIELD_DEFINITIONS[capabilityId]).toSorted(),
      );
      expect(
        Object.values(sources)
          .flat()
          .filter((name) => !Object.hasOwn(GAME_TELEMETRY_DESCRIPTIONS, name)),
      ).toEqual([]);
    }
  },
);

test("the descriptions use the field sources of the newest mapping", () => {
  expect(NEWEST_FIELD_SOURCES).toBe(
    GRPC_FRAME_MAPPING_REGISTRY.findLast(({ mapping }) => mapping !== null)
      ?.mapping?.fieldSources,
  );
});

test("the items of a list have the description of their field", () => {
  const description = getRawFieldDescription("weapons.weapons[12].name");
  expect(description).toBe(GAME_TELEMETRY_DESCRIPTIONS["weapons.weapons.name"]);
  expect(
    getStateFieldDescription(
      CapabilityId.PlayerStatus,
      "weapons.weapons[12].name",
    ),
  ).toBe(description);
});

test("a value of SAM and an unknown field have no description", () => {
  expect(
    getStateFieldDescription(
      CapabilityId.PlayerStatus,
      "last_life_event.occurred_at",
    ),
  ).toBeNull();
  expect(
    getStateFieldDescription(CapabilityId.PlayerStatus, "constructor"),
  ).toBeNull();
  expect(getRawFieldDescription("constructor")).toBeNull();
});
