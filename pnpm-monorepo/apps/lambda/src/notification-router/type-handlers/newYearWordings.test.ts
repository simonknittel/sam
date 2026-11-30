import { newYearPayloadSchema } from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import { buildWording, NEW_YEAR_WORDINGS } from "./newYearWordings";

/** The first turn of the year the greeting goes out for */
const REAL_YEAR = 2027;

const ALL_WORDINGS = NEW_YEAR_WORDINGS.map((unused, index) =>
  buildWording(REAL_YEAR, index),
);

describe("the New Year wordings", () => {
  test("stay within the limits of the payload schema", () => {
    for (const wording of ALL_WORDINGS) {
      expect(newYearPayloadSchema.safeParse(wording).success).toBe(true);
    }
  });
});
