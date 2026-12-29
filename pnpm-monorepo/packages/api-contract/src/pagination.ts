import { CursorDirection, RECORD_ID_PATTERN } from "@sam-monorepo/domain";
import * as z from "zod";

export const DEFAULT_PAGE_LIMIT = 25;

export const MAXIMUM_PAGE_LIMIT = 100;

/**
 * A cursor is an id, a key or a merged cursor (a date, a source key and an
 * id, see `encodeCursor` of the domain package). These are much shorter.
 */
const MAXIMUM_CURSOR_LENGTH = 256;

export enum PaginationErrorMessage {
  /** A `ValidationError`: usually the item of the cursor is gone */
  UnknownCursor = "Unknown cursor",
}

export const pageLimitSchema = z
  .int()
  .min(1)
  .max(MAXIMUM_PAGE_LIMIT)
  .default(DEFAULT_PAGE_LIMIT)
  .describe("The maximum number of items in the result.");

export const cursorSchema = z
  .string()
  .min(1)
  .max(MAXIMUM_CURSOR_LENGTH)
  .describe("The next_cursor of the previous result.");

/** See `RECORD_ID_PATTERN` and `flowIdSchema` */
export const idSchema = z
  .string()
  .regex(RECORD_ID_PATTERN)
  .describe("An id from an earlier result.");

/**
 * The parameters of a list in the query string of a route, where all values
 * are text
 */
export const pageQueryShape = {
  limit: z.coerce
    .number<string>()
    .int()
    .min(1)
    .max(MAXIMUM_PAGE_LIMIT)
    .default(DEFAULT_PAGE_LIMIT)
    .describe("The maximum number of items in the result."),
  cursor: cursorSchema
    .optional()
    .describe("The next_cursor or the previous_cursor of the previous result."),
  direction: z
    .enum(CursorDirection)
    .default(CursorDirection.Next)
    .describe("Give prev together with a previous_cursor."),
};
