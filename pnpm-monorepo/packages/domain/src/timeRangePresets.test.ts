import { describe, expect, test } from "vitest";
import { getTimeRangePresetDays, TimeRangePreset } from "./timeRangePresets.js";

describe("getTimeRangePresetDays", () => {
  test("the last days include today", () => {
    expect(
      getTimeRangePresetDays(TimeRangePreset.Last7Days, "2026-11-05"),
    ).toEqual({ from: "2026-10-30", to: "2026-11-05" });
    expect(
      getTimeRangePresetDays(TimeRangePreset.Last30Days, "2026-11-05"),
    ).toEqual({ from: "2026-10-07", to: "2026-11-05" });
  });

  test("the month starts on its first day and ends today", () => {
    expect(
      getTimeRangePresetDays(TimeRangePreset.ThisMonth, "2026-11-05"),
    ).toEqual({ from: "2026-11-01", to: "2026-11-05" });
  });

  test("the previous month of January is December of the year before", () => {
    expect(
      getTimeRangePresetDays(TimeRangePreset.PreviousMonth, "2026-01-15"),
    ).toEqual({ from: "2025-12-01", to: "2025-12-31" });
  });

  test("the previous month ends on its last day, also in a leap year", () => {
    expect(
      getTimeRangePresetDays(TimeRangePreset.PreviousMonth, "2028-03-31"),
    ).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });

  test("the years cover their calendar days", () => {
    expect(
      getTimeRangePresetDays(TimeRangePreset.ThisYear, "2026-11-05"),
    ).toEqual({ from: "2026-01-01", to: "2026-11-05" });
    expect(
      getTimeRangePresetDays(TimeRangePreset.PreviousYear, "2026-11-05"),
    ).toEqual({ from: "2025-01-01", to: "2025-12-31" });
  });
});
