import { expect, test } from "vitest";
import {
  MAXIMUM_SETTING_KEY_LENGTH,
  SETTINGS,
  SETTING_FAMILIES,
  SettingFamily,
  SettingKey,
  getSettingFamilyKeys,
  parseSettingValue,
  resolveSettingKey,
} from "./settingRegistry.js";
import {
  SettingScope,
  type SettingDefinition,
  type SettingFamilyDefinition,
} from "./settingTypes.js";

/** Lowercase snake_case segments with dots, see `SettingKey` */
const KEY_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

test("each key fits the pattern and resolves to its definition", () => {
  for (const key of Object.values(SettingKey)) {
    expect(key).toMatch(KEY_PATTERN);
    expect(resolveSettingKey(key)?.definition).toBe(SETTINGS[key]);
  }

  for (const family of Object.values(SettingFamily)) {
    const { members }: SettingFamilyDefinition = SETTING_FAMILIES[family];
    const keys = getSettingFamilyKeys(family);

    for (const key of keys) {
      expect(key).toMatch(KEY_PATTERN);
      expect(key.length).toBeLessThanOrEqual(MAXIMUM_SETTING_KEY_LENGTH);
    }
    expect(keys.map((key) => resolveSettingKey(key)?.member)).toEqual(
      members.all ?? [],
    );
  }

  expect(resolveSettingKey("mcp.tools.list_events")).toMatchObject({
    family: SettingFamily.McpTool,
    member: "list_events",
  });
});

test("an unknown key resolves to null", () => {
  for (const key of [
    "unknown",
    "notifications.web_push.unknown_type",
    "notifications.web_push",
    "seasonal.themes.new-year",
    "mcp.tools.Not-A-Tool",
    `mcp.tools.${"a".repeat(MAXIMUM_SETTING_KEY_LENGTH)}`,
  ])
    expect(resolveSettingKey(key)).toBeNull();
});

test("each default passes its schema, and each admin setting has a permission", () => {
  const definitions: (SettingDefinition | SettingFamilyDefinition)[] = [
    ...Object.values(SETTINGS),
    ...Object.values(SETTING_FAMILIES),
  ];

  for (const definition of definitions) {
    expect(definition.schema.parse(definition.defaultValue)).toEqual(
      definition.defaultValue,
    );
    if (definition.scope === SettingScope.Admin)
      expect(definition.permission).not.toBeNull();
  }
});

test("a stored value that the schema refuses gives the default", () => {
  expect(parseSettingValue(SettingKey.AuecConversionRate, 0)).toBe(1);
});
