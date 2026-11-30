import { expect, test } from "vitest";
import { wallTimeSchema } from "./wallTimeSchema";

test("the wall time schema gives a validation error, not an exception, for a day that the calendar does not have", () => {
  expect(wallTimeSchema.safeParse("2026-02-30T10:00").success).toBe(false);
});
