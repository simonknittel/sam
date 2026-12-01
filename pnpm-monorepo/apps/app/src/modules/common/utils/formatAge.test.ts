import { describe, expect, it } from "vitest";
import { formatAge } from "./formatAge";

const NOW = new Date("2026-12-01T12:00:00.000Z");

const secondsBefore = (seconds: number) =>
  new Date(NOW.getTime() - seconds * 1_000);

describe("formatAge", () => {
  it.each([
    { seconds: 0, expected: "vor 0 Sekunde(n)" },
    { seconds: 1, expected: "vor 1 Sekunde(n)" },
    { seconds: 59, expected: "vor 59 Sekunde(n)" },
    { seconds: 60, expected: "vor 1 Minute(n)" },
    { seconds: 3_599, expected: "vor 59 Minute(n)" },
    { seconds: 3_600, expected: "vor 1 Stunde(n)" },
    { seconds: 86_399, expected: "vor 23 Stunde(n)" },
    { seconds: 86_400, expected: "vor 1 Tag(en)" },
    { seconds: 30 * 86_400, expected: "vor 30 Tag(en)" },
  ])("formats an age of $seconds seconds", ({ seconds, expected }) => {
    expect(formatAge(secondsBefore(seconds), NOW)).toBe(expected);
  });

  it("counts only whole seconds", () => {
    expect(formatAge(new Date(NOW.getTime() - 1_999), NOW)).toBe(
      "vor 1 Sekunde(n)",
    );
  });

  it("gives a date in the future the age 0", () => {
    expect(formatAge(secondsBefore(-5), NOW)).toBe("vor 0 Sekunde(n)");
  });
});
