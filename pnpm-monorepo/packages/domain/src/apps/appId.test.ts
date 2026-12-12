import { expect, test } from "vitest";
import {
  APP_IDS,
  APP_KEY_PATTERN,
  APP_NAMES,
  AppKeyNamespace,
} from "../index.js";

test("each app has a unique slug that fits the key of a favorite, and a unique name", () => {
  expect(new Set(APP_IDS).size).toBe(APP_IDS.length);
  expect(new Set(APP_IDS.map((appId) => APP_NAMES[appId])).size).toBe(
    APP_IDS.length,
  );

  for (const appId of APP_IDS)
    expect(`${AppKeyNamespace.Integrated}:${appId}`).toMatch(APP_KEY_PATTERN);
});
