import * as z from "zod";
import { dateCodec } from "../dateTime.js";

const citizenReferenceRowSchema = z.object({
  id: z.string(),
  handle: z.string().nullable(),
  deletedAt: dateCodec.nullable(),
});

/** The fields that the lists of the app show (`TASK_LIST_SELECT`) */
export const taskListRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  createdAt: dateCodec,
  completedAt: dateCodec.nullable(),
  expiresAt: dateCodec.nullable(),
  repeatable: z.int(),
  cancelledAt: dateCodec.nullable(),
  deletedAt: dateCodec.nullable(),
  assignments: z.array(
    z.object({ citizenId: z.string(), citizen: citizenReferenceRowSchema }),
  ),
  /** The completions that are not deleted */
  _count: z.object({ completions: z.int() }),
});
