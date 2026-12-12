import {
  TaskRewardKind,
  TaskStatus,
  TaskVisibilityKind,
  type Actor,
} from "@sam-monorepo/application";
import * as z from "zod";
import { citizenReferenceSchema, dateTimeOutputSchema } from "../../schemas.js";

export const taskListItemOutputShape = {
  id: z.string(),
  title: z.string(),
  description: z.string().nullable().describe("Markdown."),
  status: z.enum(TaskStatus),
  created_at: dateTimeOutputSchema,
  expires_at: dateTimeOutputSchema.nullable(),
  created_by: citizenReferenceSchema.nullable(),
  assignees: z.array(citizenReferenceSchema),
  reward: z.strictObject({
    type: z.enum(TaskRewardKind),
    value: z
      .union([z.number().int(), z.string()])
      .nullable()
      .describe(
        "The SILC for each completionist, or the Markdown text of a text reward.",
      ),
  }),
  visibility: z.enum(TaskVisibilityKind),
  is_assigned_to_me: z.boolean(),
  is_new: z.boolean(),
};

export const taskOutputSchema = z.strictObject({
  ...taskListItemOutputShape,
  owner: citizenReferenceSchema
    .nullable()
    .describe("Manages the task. Null when the task has no owner."),
  managers: z
    .array(citizenReferenceSchema)
    .describe("The citizens who manage the task, without the owner."),
  manager_role_ids: z
    .array(z.string())
    .describe("The roles whose members manage the task."),
  completions: z
    .array(
      z.strictObject({
        id: z.string(),
        completed_at: dateTimeOutputSchema,
        confirmed_by: citizenReferenceSchema
          .nullable()
          .describe("The citizen who confirmed the completion."),
        completionists: z
          .array(citizenReferenceSchema)
          .describe("The citizens who got the reward."),
      }),
    )
    .describe("The completions, the newest first."),
  completion_count: z.number().int(),
  required_roles: z.array(
    z.strictObject({
      id: z.string(),
      name: z.string(),
    }),
  ),
  has_required_role: z.boolean(),
  can_manage: z.boolean(),
  is_updatable: z.boolean(),
  repeatable: z
    .number()
    .int()
    .describe(
      "How often the task can be completed in total. The task stays open until completion_count reaches it.",
    ),
  hidden_for_other_roles: z.boolean(),
  assignment_limit: z.number().int().nullable(),
});

/**
 * The task writes need a citizen (the assignments and the visibility use
 * it), like `get_task`
 */
export const isTaskWriteToolVisible = (actor: Actor) =>
  actor.authorize("task", "read") && actor.citizen !== null;
