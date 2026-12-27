import { expect, test } from "vitest";
import { formatEntityName, formatEntityNames } from "./formatEntityName";

test.each([
  ["KLWE_LaserRepeater_S4_100000000013", "LASER REPEATER S4"],
  ["BEHR_BallisticGatling_S3", "BALLISTIC GATLING S3"],
  ["Turret", "TURRET"],
])("%s", (name, text) => {
  expect(formatEntityName(name)).toBe(text);
});

test("equal names count together", () => {
  expect(
    formatEntityNames(
      "KLWE_LaserRepeater_S4_13, GATS_BallisticGatling_S3_11, KLWE_LaserRepeater_S4_14",
    ),
  ).toBe("2x LASER REPEATER S4, BALLISTIC GATLING S3");
});
