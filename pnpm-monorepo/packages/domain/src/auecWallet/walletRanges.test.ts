/**
 * The results must not depend on the time zone of the system. Run this
 * suite with the environment variable TZ set to different zones.
 */

import { describe, expect, test } from "vitest";
import {
  AuecWalletRangePreset,
  getAuecWalletCurrentPatchRange,
  getAuecWalletCustomRange,
  getAuecWalletPresetRange,
  type AuecWalletRange,
} from "./walletRanges.js";

/** 14:30 in Europe/Berlin (winter time) */
const NOW = new Date("2026-12-05T13:30:00.000Z");

const toIsoRange = (range: AuecWalletRange | null) =>
  range && {
    start: range.start?.toISOString(),
    end: range.end.toISOString(),
    comparison: range.comparison && {
      start: range.comparison.start.toISOString(),
      end: range.comparison.end.toISOString(),
    },
  };

const getIsoPresetRange = (
  preset: Parameters<typeof getAuecWalletPresetRange>[0],
  now = NOW,
) => toIsoRange(getAuecWalletPresetRange(preset, now));

describe("getAuecWalletPresetRange", () => {
  test.each([
    [
      AuecWalletRangePreset.Last24Hours,
      "2026-12-04T13:30:00.000Z",
      "2026-12-03T13:30:00.000Z",
    ],
    [
      AuecWalletRangePreset.Last7Days,
      "2026-11-28T13:30:00.000Z",
      "2026-11-21T13:30:00.000Z",
    ],
    [
      AuecWalletRangePreset.LastYear,
      "2025-12-05T13:30:00.000Z",
      "2024-12-05T13:30:00.000Z",
    ],
  ] as const)(
    "%s compares with the same period directly before",
    (preset, expectedStart, expectedComparisonStart) => {
      expect(getIsoPresetRange(preset)).toEqual({
        start: expectedStart,
        end: NOW.toISOString(),
        comparison: { start: expectedComparisonStart, end: expectedStart },
      });
    },
  );

  test.each([
    // 02:30 summer time, 7 days after 02:30 winter time
    [
      AuecWalletRangePreset.Last7Days,
      "2026-03-30T00:30:00.000Z",
      "2026-03-23T01:30:00.000Z",
      "2026-03-16T01:30:00.000Z",
    ],
    // 14:30 winter time, 30 days after 14:30 summer time
    [
      AuecWalletRangePreset.Last30Days,
      "2026-11-10T13:30:00.000Z",
      "2026-10-11T12:30:00.000Z",
      "2026-09-11T12:30:00.000Z",
    ],
  ] as const)(
    "%s counts calendar days across a change of the daylight saving time, also in the comparison range",
    (preset, now, expectedStart, expectedComparisonStart) => {
      expect(getIsoPresetRange(preset, new Date(now))).toEqual({
        start: expectedStart,
        end: now,
        comparison: { start: expectedComparisonStart, end: expectedStart },
      });
    },
  );

  test("compares this month and this year with the same part of the period before", () => {
    expect(getIsoPresetRange(AuecWalletRangePreset.ThisMonth)).toEqual({
      start: "2026-11-30T23:00:00.000Z",
      end: NOW.toISOString(),
      comparison: {
        start: "2026-10-31T23:00:00.000Z",
        end: "2026-11-05T13:30:00.000Z",
      },
    });
    expect(getIsoPresetRange(AuecWalletRangePreset.ThisYear)).toEqual({
      start: "2025-12-31T23:00:00.000Z",
      end: NOW.toISOString(),
      comparison: {
        start: "2024-12-31T23:00:00.000Z",
        end: "2025-12-05T13:30:00.000Z",
      },
    });
  });

  test("compares with the full shorter month before", () => {
    const endOfMarch = new Date("2027-03-31T08:00:00.000Z");

    expect(
      getIsoPresetRange(AuecWalletRangePreset.ThisMonth, endOfMarch),
    ).toEqual({
      start: "2027-02-28T23:00:00.000Z",
      end: endOfMarch.toISOString(),
      comparison: {
        start: "2027-01-31T23:00:00.000Z",
        end: "2027-02-28T23:00:00.000Z",
      },
    });
  });

  test("compares the previous month and the previous year with the full period before", () => {
    expect(
      getIsoPresetRange(
        AuecWalletRangePreset.PreviousMonth,
        new Date("2027-01-10T12:00:00.000Z"),
      ),
    ).toEqual({
      start: "2026-11-30T23:00:00.000Z",
      end: "2026-12-31T23:00:00.000Z",
      comparison: {
        start: "2026-10-31T23:00:00.000Z",
        end: "2026-11-30T23:00:00.000Z",
      },
    });
    expect(getIsoPresetRange(AuecWalletRangePreset.PreviousYear)).toEqual({
      start: "2024-12-31T23:00:00.000Z",
      end: "2025-12-31T23:00:00.000Z",
      comparison: {
        start: "2023-12-31T23:00:00.000Z",
        end: "2024-12-31T23:00:00.000Z",
      },
    });
  });

  test("gives all data without a comparison", () => {
    expect(getIsoPresetRange(AuecWalletRangePreset.All)).toEqual({
      start: undefined,
      end: NOW.toISOString(),
      comparison: null,
    });
  });
});

test("getAuecWalletCustomRange compares with the range of the same length directly before", () => {
  expect(
    toIsoRange(
      getAuecWalletCustomRange({
        start: new Date("2026-12-01T10:00:00.000Z"),
        end: new Date("2026-12-01T12:30:00.000Z"),
      }),
    ),
  ).toEqual({
    start: "2026-12-01T10:00:00.000Z",
    end: "2026-12-01T12:30:00.000Z",
    comparison: {
      start: "2026-12-01T07:30:00.000Z",
      end: "2026-12-01T10:00:00.000Z",
    },
  });
});

test("getAuecWalletCurrentPatchRange starts at the latest release up to now", () => {
  const releases = [
    "2026-11-20T15:00:00.000Z",
    "2026-12-10T15:00:00.000Z",
    "2026-09-01T15:00:00.000Z",
  ].map((releasedAt) => ({ releasedAt: new Date(releasedAt) }));

  expect(toIsoRange(getAuecWalletCurrentPatchRange(releases, NOW))).toEqual({
    start: "2026-11-20T15:00:00.000Z",
    end: NOW.toISOString(),
    comparison: {
      start: "2026-09-01T15:00:00.000Z",
      end: "2026-11-20T15:00:00.000Z",
    },
  });
  expect(
    toIsoRange(getAuecWalletCurrentPatchRange(releases.slice(0, 2), NOW)),
  ).toMatchObject({ start: "2026-11-20T15:00:00.000Z", comparison: null });
  expect(getAuecWalletCurrentPatchRange(releases.slice(1, 2), NOW)).toBeNull();
});
