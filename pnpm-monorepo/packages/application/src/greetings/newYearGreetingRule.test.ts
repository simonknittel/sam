import { describe, expect, test } from "vitest";
import { shouldGreetForNewYear } from "./newYearGreetingRule.js";

const inZone = (timezone: string | null) => ({
  timezone,
  newYearGreetingSentAt: null,
});

describe("the runs around the turn of the year", () => {
  test("greets the first time zone 14 hours before Berlin", () => {
    const now = new Date("2026-12-31T10:00:00Z");

    expect(shouldGreetForNewYear(inZone("Pacific/Kiritimati"), now)).toBe(true);
    expect(shouldGreetForNewYear(inZone("Asia/Tokyo"), now)).toBe(false);
    expect(shouldGreetForNewYear(inZone("Europe/Berlin"), now)).toBe(false);
    expect(shouldGreetForNewYear(inZone(null), now)).toBe(false);
    expect(shouldGreetForNewYear(inZone("Pacific/Honolulu"), now)).toBe(false);
  });

  test("greets Berlin and the citizens without a time zone at their midnight", () => {
    // 2026-12-31 23:00 in Europe/Berlin, already 2027 in Asia/Tokyo
    expect(
      shouldGreetForNewYear(inZone(null), new Date("2026-12-31T22:00:00Z")),
    ).toBe(false);

    const now = new Date("2026-12-31T23:05:00Z");

    expect(shouldGreetForNewYear(inZone("Europe/Berlin"), now)).toBe(true);
    expect(shouldGreetForNewYear(inZone(null), now)).toBe(true);
    expect(shouldGreetForNewYear(inZone("America/New_York"), now)).toBe(false);
    expect(shouldGreetForNewYear(inZone("Pacific/Honolulu"), now)).toBe(false);
  });

  test("greets the last time zone 10 hours after Berlin", () => {
    const now = new Date("2027-01-01T10:05:00Z");

    expect(shouldGreetForNewYear(inZone("Pacific/Honolulu"), now)).toBe(true);
  });
});
