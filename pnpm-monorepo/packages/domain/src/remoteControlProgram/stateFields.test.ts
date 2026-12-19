import { expect, test } from "vitest";
import type * as z from "zod";
import { CapabilityId, type StateCapabilityId } from "./catalog.js";
import {
  getStateFieldDefinition,
  hasStateFieldHistory,
  listStateFieldEntries,
  listStateFieldPathsBelow,
  STATE_FIELD_DEFINITIONS,
  StateFieldContentKind,
  StateFieldKind,
} from "./stateFields.js";
import {
  gameSessionValueSchema,
  locationValueSchema,
  playerStatusValueSchema,
  walletBalanceValueSchema,
} from "./stateValues.js";

const VALUE_SCHEMAS: Readonly<Record<StateCapabilityId, z.ZodType>> = {
  [CapabilityId.PlayerStatus]: playerStatusValueSchema,
  [CapabilityId.WalletBalance]: walletBalanceValueSchema,
  [CapabilityId.Location]: locationValueSchema,
  [CapabilityId.GameSession]: gameSessionValueSchema,
};

interface SchemaField {
  readonly path: string;
  readonly type: string;
}

const listSchemaFields = (
  schema: z.core.$ZodType,
  path = "",
): SchemaField[] => {
  const { def } = schema._zod as z.core.$ZodTypes["_zod"];
  switch (def.type) {
    case "nullable":
      return listSchemaFields(def.innerType, path);
    case "object":
      return Object.entries(def.shape).flatMap(([key, item]) =>
        listSchemaFields(item, path === "" ? key : `${path}.${key}`),
      );
    case "array":
      return listSchemaFields(def.element, `${path}[]`);
    default:
      return [{ path, type: def.type }];
  }
};

const KINDS_BY_TYPE: Readonly<Record<string, readonly StateFieldKind[]>> = {
  boolean: [StateFieldKind.Flag],
  string: [StateFieldKind.Text, StateFieldKind.Time],
  number: [
    StateFieldKind.Measurement,
    StateFieldKind.Count,
    StateFieldKind.Code,
    StateFieldKind.Time,
    StateFieldKind.Clock,
  ],
};

test.each(Object.values(CapabilityId).filter((id) => id in VALUE_SCHEMAS))(
  "each field of %s has a definition with a kind of its type",
  (id) => {
    const capabilityId = id as StateCapabilityId;
    const fields = listSchemaFields(VALUE_SCHEMAS[capabilityId]);
    const definitions = STATE_FIELD_DEFINITIONS[capabilityId];

    expect(Object.keys(definitions)).toEqual(fields.map(({ path }) => path));
    for (const { path, type } of fields)
      expect(KINDS_BY_TYPE[type], path).toContain(definitions[path]?.kind);
  },
);

test("finds the definition of a list item by its index, and refuses other paths", () => {
  expect(
    getStateFieldDefinition(
      CapabilityId.PlayerStatus,
      "weapons.weapons[12].is_ready",
    )?.kind,
  ).toBe(StateFieldKind.Flag);

  for (const path of [
    "weapons.weapons[].is_ready",
    "weapons.weapons",
    "vehicle",
    "toString",
    "vehicle.speed[0]",
  ])
    expect(
      getStateFieldDefinition(CapabilityId.PlayerStatus, path),
      path,
    ).toBeUndefined();
});

test("a clock has no history", () => {
  expect(
    hasStateFieldHistory(CapabilityId.GameSession, "debug.universe_time"),
  ).toBe(false);
  expect(
    hasStateFieldHistory(CapabilityId.GameSession, "debug.frames_per_second"),
  ).toBe(true);
});

test("lists the fields of a value with their paths", () => {
  expect(
    listStateFieldEntries({
      locations: [{ id: "Nyx_Levski", name: "Levski" }],
      jurisdiction: null,
      faces: [],
      is_armistice_zone: false,
    }),
  ).toEqual([
    {
      path: "locations[0].id",
      content: { kind: StateFieldContentKind.Scalar, value: "Nyx_Levski" },
    },
    {
      path: "locations[0].name",
      content: { kind: StateFieldContentKind.Scalar, value: "Levski" },
    },
    { path: "jurisdiction", content: { kind: StateFieldContentKind.Null } },
    { path: "faces", content: { kind: StateFieldContentKind.Empty } },
    {
      path: "is_armistice_zone",
      content: { kind: StateFieldContentKind.Scalar, value: false },
    },
  ]);
});

test("lists the fields below an empty part, with one path for each list", () => {
  expect(
    listStateFieldPathsBelow(CapabilityId.PlayerStatus, "vehicle.shields"),
  ).toEqual(["vehicle.shields.total", "vehicle.shields.faces"]);
  expect(listStateFieldPathsBelow(CapabilityId.Location, "")).toEqual([
    "locations",
    "jurisdiction.id",
    "jurisdiction.name",
    "is_armistice_zone",
  ]);
  expect(
    listStateFieldPathsBelow(CapabilityId.PlayerStatus, "vehicle.speed"),
  ).toEqual([]);
});
