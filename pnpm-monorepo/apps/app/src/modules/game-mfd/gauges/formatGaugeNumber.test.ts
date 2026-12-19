import { GaugeUnit } from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import { formatGaugeNumber } from "./formatGaugeNumber";

describe("formatGaugeNumber()", () => {
  test.each([
    [null, GaugeUnit.Percent, 0, "---", null],
    [99.6, GaugeUnit.Percent, 0, "100", "%"],
    [-0.2, GaugeUnit.MetersPerSecond, 0, "0", "m/s"],
    [9_999, GaugeUnit.Meters, 0, "9,999", "m"],
    [-12_340, GaugeUnit.Meters, 0, "-12.3", "km"],
    [47_200_000_000, GaugeUnit.Meters, 0, "47.2", "Gm"],
    [125.4, GaugeUnit.Seconds, 0, "2:05", null],
    [3_725, GaugeUnit.Seconds, 0, "1:02:05", null],
    [0.0214, null, 3, "0.021", null],
  ])("%s in %s", (value, unit, fractionDigits, text, shownUnit) => {
    expect(formatGaugeNumber(value, unit, fractionDigits)).toEqual({
      text,
      unit: shownUnit,
    });
  });
});
