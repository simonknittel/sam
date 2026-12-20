import { expect, test } from "vitest";
import { formatShipName } from "./formatShipName";

test.each([
  ["RSI Apollo Medivac", "Apollo Medivac"],
  ["Aegis Gladius", "Gladius"],
  ["Gladius", "Gladius"],
])("%s", (name, text) => {
  expect(formatShipName(name)).toBe(text);
});
