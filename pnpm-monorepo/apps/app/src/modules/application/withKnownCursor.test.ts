import {
  PaginationErrorMessage,
  ValidationError,
} from "@sam-monorepo/api-contract";
import { expect, test, vi } from "vitest";
import { withKnownCursor } from "./withKnownCursor";

const readPage = vi.fn(async (cursor: string | undefined) => {
  if (cursor === "stale")
    throw new ValidationError(PaginationErrorMessage.UnknownCursor);
  if (cursor === "refused") throw new ValidationError("Another problem");

  return cursor ?? "first page";
});

test("reads the first page without a cursor and for a cursor that nobody knows", async () => {
  await expect(withKnownCursor(null, readPage)).resolves.toBe("first page");
  await expect(withKnownCursor("known", readPage)).resolves.toBe("known");
  await expect(withKnownCursor("stale", readPage)).resolves.toBe("first page");
  await expect(withKnownCursor("x".repeat(257), readPage)).resolves.toBe(
    "first page",
  );
});

test("gives a different error to the caller", async () => {
  await expect(withKnownCursor("refused", readPage)).rejects.toThrow(
    "Another problem",
  );
});
