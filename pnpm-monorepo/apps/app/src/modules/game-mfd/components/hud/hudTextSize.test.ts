import { expect, test } from "vitest";
import { getLineWidth, getTextWidth } from "./hudTextSize";

test.each([
  ["Gladius", 2, "Gladius"],
  ["Mercury Star Runner", 2, "Star Runner"],
  ["Mercury Star Runner", 3, "Mercury"],
  ["RSI_Apollo_Medivac", 2, "RSI_Apollo_"],
  ["Deliver 4 SCU of cargo", 3, "of cargo"],
])("%s in %d lines", (text, lineCount, longestLine) => {
  expect(getLineWidth(text, lineCount)).toBe(getTextWidth(longestLine));
});
