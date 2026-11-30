import { describe, expect, test } from "vitest";
import { getEventEndTime } from "./eventEndTime.js";

describe("getEventEndTime", () => {
  test("ends an event without an explicit end 4 hours after its start", () => {
    expect(
      getEventEndTime({
        startTime: new Date("2026-09-04T12:00:00Z"),
        endTime: null,
      }).toISOString(),
    ).toBe("2026-09-04T16:00:00.000Z");
  });
});
