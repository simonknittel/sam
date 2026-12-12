import { expect, test } from "vitest";
import { SeasonalEventKey } from "../seasonal/seasonalCalendar.js";
import {
  MAXIMUM_SETTING_KEY_LENGTH,
  SETTINGS,
  SETTING_FAMILIES,
  SettingFamily,
  SettingKey,
  getSettingFamilyKey,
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

const allKeysOfClosedFamilies = () =>
  Object.values(SettingFamily).flatMap((family) => {
    const { members }: SettingFamilyDefinition = SETTING_FAMILIES[family];

    return (members.all ?? []).map((member) => ({
      family,
      member,
      key: `${family}.${members.toKeySegment(member)}`,
    }));
  });

test("each key fits the pattern and resolves to its definition", () => {
  for (const key of Object.values(SettingKey)) {
    expect(key).toMatch(KEY_PATTERN);
    expect(resolveSettingKey(key)?.definition).toBe(SETTINGS[key]);
  }

  for (const { family, member, key } of allKeysOfClosedFamilies()) {
    expect(key).toMatch(KEY_PATTERN);
    expect(key.length).toBeLessThanOrEqual(MAXIMUM_SETTING_KEY_LENGTH);
    expect(resolveSettingKey(key)).toMatchObject({ family, member });
  }

  expect(resolveSettingKey("mcp.tools.list_events")).toMatchObject({
    family: SettingFamily.McpTool,
    member: "list_events",
  });
});

test("a member with a dash gets an underscore in its key", () => {
  expect(
    getSettingFamilyKey(SettingFamily.SeasonalTheme, SeasonalEventKey.NewYear),
  ).toBe("seasonal.themes.new_year");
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
  expect(parseSettingValue(SettingKey.AuecConversionRate, 250)).toBe(250);
  expect(parseSettingValue(SettingKey.AuecConversionRate, 0)).toBe(1);
  expect(parseSettingValue(SettingKey.AuecConversionRate, undefined)).toBe(1);
  expect(
    parseSettingValue(SettingKey.WikiIframeAllowlist, ["Example.com "]),
  ).toEqual(["example.com"]);
  expect(
    parseSettingValue(SettingKey.WikiIframeAllowlist, ["not a hostname"]),
  ).toEqual([]);
});
