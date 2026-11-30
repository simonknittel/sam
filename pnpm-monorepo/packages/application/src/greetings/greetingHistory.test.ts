import { describe, expect, test } from "vitest";
import { hasGreetingInLocalYear } from "./greetingHistory.js";

describe("hasGreetingInLocalYear", () => {
  test("a greeting counts in its local year, but not in the next one", () => {
    // 2027-01-01 13:00 in Europe/Berlin
    const now = new Date("2027-01-01T12:00:00Z");

    expect(
      hasGreetingInLocalYear(
        new Date("2027-01-01T00:10:00Z"),
        now,
        "Europe/Berlin",
      ),
    ).toBe(true);
    expect(
      hasGreetingInLocalYear(
        new Date("2026-01-01T00:10:00Z"),
        now,
        "Europe/Berlin",
      ),
    ).toBe(false);
  });

  test("a greeting at the turn of the year in Pacific/Kiritimati still counts after a move to Europe/Berlin", () => {
    // 2027-01-01 00:05 in Pacific/Kiritimati (UTC+14), 2026 in Europe/Berlin
    const greetingSentAt = new Date("2026-12-31T10:05:00Z");

    expect(
      hasGreetingInLocalYear(
        greetingSentAt,
        new Date("2027-01-01T09:00:00Z"),
        "Europe/Berlin",
      ),
    ).toBe(true);
    expect(
      hasGreetingInLocalYear(
        greetingSentAt,
        new Date("2028-01-01T09:00:00Z"),
        "Europe/Berlin",
      ),
    ).toBe(false);
  });

  /**
   * In Pacific/Niue (UTC-11), the greeting falls into 2026, and January 1 of
   * 2027 lasts until 2027-01-02 11:00 UTC. This is the widest gap that the
   * allowlist of the app can produce.
   */
  test("a greeting at the turn of the year in Pacific/Kiritimati still counts 48 hours later after a move to Pacific/Niue", () => {
    const greetingSentAt = new Date("2026-12-31T10:00:00Z");

    expect(
      hasGreetingInLocalYear(
        greetingSentAt,
        new Date("2027-01-02T10:00:00Z"),
        "Pacific/Niue",
      ),
    ).toBe(true);
    expect(
      hasGreetingInLocalYear(
        greetingSentAt,
        new Date("2027-01-02T10:45:00Z"),
        "Pacific/Niue",
      ),
    ).toBe(true);
  });
});
