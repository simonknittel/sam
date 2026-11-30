import { describe, expect, test } from "vitest";
import { findPrecedingIsoDate } from "./findPrecedingIsoDate.js";

describe("findPrecedingIsoDate", () => {
  test("gives nothing when no timestamped line precedes the position", () => {
    const fileContent = "first line\r\nsecond line\r\nException";

    expect(
      findPrecedingIsoDate(fileContent, fileContent.indexOf("Exception")),
    ).toBeNull();
    expect(findPrecedingIsoDate(fileContent, 0)).toBeNull();
  });

  test("skips the line which holds the position itself", () => {
    const fileContent = "<2026-01-01T00:00:00.000Z> first\n<not-a-date> second";

    expect(findPrecedingIsoDate(fileContent, fileContent.indexOf("<not"))).toBe(
      "2026-01-01T00:00:00.000Z",
    );
  });
});
