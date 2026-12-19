import { expect, test } from "vitest";
import { formatWeaponName } from "./formatWeaponName";

test.each([
  ["KLWE_LaserRepeater_S4_100000000013", "LASER REPEATER S4"],
  ["BEHR_BallisticGatling_S3", "BALLISTIC GATLING S3"],
  ["Turret", "TURRET"],
])("%s", (name, text) => {
  expect(formatWeaponName(name)).toBe(text);
});
