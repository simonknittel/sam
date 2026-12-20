import { expect, test } from "vitest";
import { CapabilityId, STATE_CAPABILITY_IDS } from "./catalog.js";
import { GAME_TELEMETRY_DESCRIPTIONS } from "./gameTelemetryDescriptions.js";
import { STATE_FIELD_DEFINITIONS } from "./stateFields.js";
import {
  getRawFieldDescription,
  getStateFieldDescription,
  STATE_FIELD_SOURCES,
} from "./stateFieldSources.js";

test("each field of the states has its official fields", () => {
  for (const capabilityId of STATE_CAPABILITY_IDS) {
    const sources = STATE_FIELD_SOURCES[capabilityId];
    expect(Object.keys(sources).toSorted()).toEqual(
      Object.keys(STATE_FIELD_DEFINITIONS[capabilityId]).toSorted(),
    );
    expect(
      Object.values(sources)
        .flat()
        .filter((name) => !Object.hasOwn(GAME_TELEMETRY_DESCRIPTIONS, name)),
    ).toEqual([]);
  }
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
