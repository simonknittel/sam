/**
 * The id of a row: `cuid()` (25 characters) or `cuid(2)` (at most 32
 * characters). Both have only lowercase letters and digits, thus one pattern
 * accepts both. Rows that a migration made with `gen_random_uuid()` have a
 * UUID, which this pattern refuses.
 */
export const RECORD_ID_PATTERN = /^[a-z0-9]{1,32}$/;
