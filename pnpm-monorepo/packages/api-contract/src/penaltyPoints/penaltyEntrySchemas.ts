import * as z from "zod";
import {
  DATE_TIME_INPUT_DESCRIPTION,
  dateTimeInputSchema,
  dateTimeOutputSchema,
} from "../dateTime.js";
import { cursorSchema, idSchema, pageLimitSchema } from "../pagination.js";

/** The length of the text field of the form */
const MAXIMUM_REASON_LENGTH = 512;

export enum PenaltyEntryStatus {
  Active = "active",
  Inactive = "inactive",
  NotDeleted = "not_deleted",
  Deleted = "deleted",
}

const penaltyEntryCitizenSchema = z.object({
  id: z.string(),
  handle: z.string().nullable().describe("Null for a deleted citizen."),
  deleted_at: dateTimeOutputSchema.nullable(),
});

export const penaltyEntryOutputSchema = z.object({
  id: z.string(),
  citizen: penaltyEntryCitizenSchema,
  points: z.number().int(),
  reason: z.string().nullable(),
  created_at: dateTimeOutputSchema,
  created_by: penaltyEntryCitizenSchema.nullable(),
  expires_at: dateTimeOutputSchema
    .nullable()
    .describe("Null for an entry that never expires."),
  deleted_at: dateTimeOutputSchema.nullable(),
});

export type PenaltyEntryCitizenOutput = z.output<
  typeof penaltyEntryCitizenSchema
>;

export type PenaltyEntryOutput = z.output<typeof penaltyEntryOutputSchema>;

export const createPenaltyEntryInputSchema = z.object({
  citizen_id: idSchema.describe("The citizen who gets the penalty points."),
  // The database column is a 32-bit integer
  points: z.int32().min(1),
  reason: z
    .string()
    .trim()
    .max(MAXIMUM_REASON_LENGTH)
    .optional()
    .describe("Why the citizen gets the points."),
  expires_at: dateTimeInputSchema
    .optional()
    .describe(
      `When the points expire. ${DATE_TIME_INPUT_DESCRIPTION} Without it, the points never expire.`,
    ),
});

export const deletePenaltyEntryInputSchema = z.object({
  penalty_entry_id: idSchema.describe("The id of the penalty entry."),
});

export const listPenaltyEntriesInputSchema = z.object({
  status: z
    .enum(PenaltyEntryStatus)
    .default(PenaltyEntryStatus.Active)
    .describe(
      "active: not expired and not deleted. inactive: expired and not deleted. not_deleted: active and inactive. deleted: only the deleted entries.",
    ),
  citizen_id: idSchema.optional().describe("Only the entries of this citizen."),
  limit: pageLimitSchema,
  cursor: cursorSchema.optional(),
});

export const listPenaltyEntriesOutputSchema = z.object({
  entries: z.array(penaltyEntryOutputSchema),
  next_cursor: z.string().nullable(),
  previous_cursor: z.string().nullable(),
});

export type ListPenaltyEntriesOutput = z.output<
  typeof listPenaltyEntriesOutputSchema
>;
