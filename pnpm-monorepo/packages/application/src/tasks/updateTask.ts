import { DATE_TIME_INPUT_DESCRIPTION } from "@sam-monorepo/api-contract";
import { TaskRewardType, TaskVisibility } from "@sam-monorepo/database/browser";
import type { Prisma } from "@sam-monorepo/database/client";
import {
  AuditEventType,
  NotificationKind,
  type AuditEventInput,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { requireCitizen, type Actor } from "../actor.js";
import type { ApplicationContext, Notification } from "../context.js";
import { ConflictError, ForbiddenError, ValidationError } from "../errors.js";
import { triggerNotificationsAfterSave } from "../notifications.js";
import { requireVisibleRoles } from "../roles/roleVisibility.js";
import { requireActiveCitizens } from "../spynet/requireActiveCitizens.js";
import { withSpan } from "../withSpan.js";
import { taskIdSchema } from "./getTask.js";
import {
  findTaskOutput,
  type GetTaskOutput,
  type VisibleTask,
} from "./taskDetails.js";
import { TaskErrorMessage } from "./taskErrors.js";
import { requireManageableTask } from "./taskGuards.js";
import { taskFieldSchemas } from "./taskInput.js";
import { COMPLETION_COUNT_SELECT } from "./taskListSelect.js";
import { lockTask } from "./taskLock.js";
import { isAllowedToChangeTaskSilc } from "./taskRules.js";
import { getOpenTasksWhere } from "./taskWhere.js";

export const updateTaskInputSchema = z.object({
  task_id: taskIdSchema,
  title: taskFieldSchemas.title.optional(),
  description: taskFieldSchemas.description.optional(),
  expires_at: taskFieldSchemas.expires_at
    .nullable()
    .optional()
    .describe(
      `When the task expires. ${DATE_TIME_INPUT_DESCRIPTION} Null: the task never expires.`,
    ),
  repeatable: taskFieldSchemas.repeatable
    .optional()
    .describe(
      "How often the task can be completed in total. It must be at least the completion_count of the task, and the value of completion_count completes the task. For a task with a new_silc reward, a change needs the permission to create new SILC.",
    ),
  reward_silc_value: taskFieldSchemas.reward_silc_value
    .optional()
    .describe(
      "The SILC for each completionist. Only for a task with a new_silc reward; needs the permission to create new SILC.",
    ),
  reward_text: taskFieldSchemas.reward_text
    .optional()
    .describe(
      "The reward as a Markdown text. Only for a task with a text reward.",
    ),
  required_role_ids: taskFieldSchemas.required_role_ids
    .optional()
    .describe(
      "Only for a public task: the full new list of the roles of which a citizen must have one to accept the task, from list_roles.",
    ),
  hidden_for_other_roles: taskFieldSchemas.hidden_for_other_roles
    .optional()
    .describe(
      "Only for a public task: whether the task is hidden from the citizens without a required role. Its owner, its managers, its assignees, its completionists and task;manage still see it.",
    ),
  assignment_limit: taskFieldSchemas.assignment_limit
    .optional()
    .describe(
      "Only for a public task: the maximum number of citizens that can accept the task, or null for no limit.",
    ),
  assignee_ids: taskFieldSchemas.assignee_ids
    .optional()
    .describe(
      "Only for a public task: the full new list of the citizens who accepted the task, from a Spynet tool. The citizens that are not in the list lose their assignment.",
    ),
});

export type UpdateTaskInput = z.infer<typeof updateTaskInputSchema>;

/**
 * The change of one field group: the per-field forms of the task page each
 * change one group, and each group writes its own audit event
 */
interface TaskChange {
  readonly data: Prisma.TaskUpdateInput;
  readonly auditEvent: AuditEventInput;
  readonly notification?: Notification;
}

const getAssignmentWrites = (
  task: VisibleTask,
  assigneeIds: readonly string[],
  createdById: string,
): Prisma.TaskUpdateInput["assignments"] => {
  const newAssigneeIds = new Set(assigneeIds);
  const currentAssigneeIds = new Set(
    task.assignments.map((assignment) => assignment.citizenId),
  );

  return {
    deleteMany: {
      citizenId: {
        in: [...currentAssigneeIds].filter(
          (citizenId) => !newAssigneeIds.has(citizenId),
        ),
      },
    },
    createMany: {
      data: [...newAssigneeIds]
        .filter((citizenId) => !currentAssigneeIds.has(citizenId))
        .map((citizenId) => ({ citizenId, createdById })),
    },
  };
};

const getTaskChanges = (
  task: VisibleTask,
  input: UpdateTaskInput,
  actor: Actor,
): TaskChange[] => {
  const taskId = task.id;
  const changes: TaskChange[] = [];

  if (input.title !== undefined)
    changes.push({
      data: { title: input.title },
      auditEvent: {
        type: AuditEventType.TASK_TITLE_UPDATED,
        data: { taskId, previousTitle: task.title, newTitle: input.title },
        createdById: actor.userId,
      },
    });

  if (input.description !== undefined)
    changes.push({
      data: { description: input.description },
      auditEvent: {
        type: AuditEventType.TASK_DESCRIPTION_UPDATED,
        data: {
          taskId,
          previousDescription: task.description,
          newDescription: input.description,
        },
        createdById: actor.userId,
      },
    });

  if (input.expires_at !== undefined) {
    const expiresAt = input.expires_at;
    changes.push({
      data: { expiresAt },
      auditEvent: {
        type: AuditEventType.TASK_EXPIRES_AT_UPDATED,
        data: {
          taskId,
          previousExpiresAt: task.expiresAt,
          newExpiresAt: expiresAt,
        },
        createdById: actor.userId,
      },
    });
  }

  if (input.repeatable !== undefined)
    changes.push({
      data: { repeatable: input.repeatable },
      auditEvent: {
        type: AuditEventType.TASK_REPEATABLE_UPDATED,
        data: {
          taskId,
          previousRepeatable: task.repeatable,
          newRepeatable: input.repeatable,
        },
        createdById: actor.userId,
      },
    });

  if (input.reward_silc_value !== undefined) {
    // The reward CHECK constraint refuses a SILC value on a text reward
    if (task.rewardType !== TaskRewardType.NEW_SILC)
      throw new ValidationError(TaskErrorMessage.TextRewardOnly);

    changes.push({
      data: { rewardSilcValue: input.reward_silc_value },
      auditEvent: {
        type: AuditEventType.TASK_REWARD_NEW_SILC_UPDATED,
        data: {
          taskId,
          previousValue: task.rewardSilcValue,
          newValue: input.reward_silc_value,
        },
        createdById: actor.userId,
      },
    });
  }

  if (input.reward_text !== undefined) {
    // The reward CHECK constraint refuses a text on a SILC reward
    if (task.rewardType !== TaskRewardType.TEXT)
      throw new ValidationError(TaskErrorMessage.SilcRewardOnly);

    changes.push({
      data: { rewardTypeTextValue: input.reward_text },
      auditEvent: {
        type: AuditEventType.TASK_REWARD_TEXT_UPDATED,
        data: {
          taskId,
          previousValue: task.rewardTypeTextValue,
          newValue: input.reward_text,
        },
        createdById: actor.userId,
      },
    });
  }

  if (
    input.required_role_ids !== undefined ||
    input.hidden_for_other_roles !== undefined
  )
    changes.push({
      data: {
        requiredRoles: input.required_role_ids && {
          set: [...new Set(input.required_role_ids)].map((roleId) => ({
            id: roleId,
          })),
        },
        hiddenForOtherRoles: input.hidden_for_other_roles,
      },
      auditEvent: {
        type: AuditEventType.TASK_REQUIRED_ROLES_UPDATED,
        data: { taskId },
        createdById: actor.userId,
      },
    });

  if (input.assignment_limit !== undefined || input.assignee_ids !== undefined)
    changes.push({
      data: {
        assignmentLimit: input.assignment_limit,
        assignments:
          input.assignee_ids &&
          getAssignmentWrites(
            task,
            input.assignee_ids,
            requireCitizen(actor).id,
          ),
      },
      auditEvent: {
        type: AuditEventType.TASK_ASSIGNMENTS_UPDATED,
        data: { taskId },
        createdById: actor.userId,
      },
      notification: {
        type: NotificationKind.TaskAssignmentUpdated,
        payload: { taskId },
      },
    });

  return changes;
};

/**
 * A total that is equal to the number of the completions closes the task: the
 * task then has all its completions. A lower total is not possible. The
 * number is read after the lock of the task, thus a parallel completion
 * cannot change it.
 */
const getNewTotalData = async (
  transaction: Prisma.TransactionClient,
  taskId: string,
  repeatable: number,
  now: Date,
): Promise<Prisma.TaskUpdateInput> => {
  const lockedTask = await transaction.task.findFirst({
    where: { AND: [{ id: taskId }, getOpenTasksWhere(now)] },
    select: COMPLETION_COUNT_SELECT,
  });
  if (!lockedTask) throw new ConflictError(TaskErrorMessage.NotOpen);

  const completionCount = lockedTask._count.completions;
  if (repeatable < completionCount)
    throw new ValidationError(TaskErrorMessage.RepeatableBelowCompletionCount);

  return repeatable === completionCount ? { completedAt: now } : {};
};

/**
 * The checks of the fields that the forms of the task page check with their
 * choices: the forms of the assignees, the assignment limit and the required
 * roles exist only for a public task, the pickers offer the citizens that
 * are not deleted and the roles that the actor can see, and only a creator
 * of new SILC changes the reward or the total of a task with new SILC
 */
const requireAllowedChanges = async (
  context: ApplicationContext,
  actor: Actor,
  task: VisibleTask,
  input: UpdateTaskInput,
) => {
  const changesPublicFields =
    input.assignee_ids !== undefined ||
    input.assignment_limit !== undefined ||
    input.required_role_ids !== undefined ||
    input.hidden_for_other_roles !== undefined;
  if (changesPublicFields && task.visibility !== TaskVisibility.PUBLIC)
    throw new ValidationError(TaskErrorMessage.OnlyForPublicTask);

  if (
    (input.reward_silc_value !== undefined || input.repeatable !== undefined) &&
    !isAllowedToChangeTaskSilc(actor, task)
  )
    throw new ForbiddenError(
      "Only a creator of new SILC can change the reward or the total of a task with new SILC",
    );

  // Only the new entries: an entry that the task has already can stay
  if (input.assignee_ids) {
    const currentAssigneeIds = new Set(
      task.assignments.map((assignment) => assignment.citizenId),
    );
    await requireActiveCitizens(
      context,
      input.assignee_ids.filter(
        (citizenId) => !currentAssigneeIds.has(citizenId),
      ),
      TaskErrorMessage.UnknownAssignee,
    );
  }
  if (input.required_role_ids) {
    const currentRoleIds = new Set(task.requiredRoles.map((role) => role.id));
    await requireVisibleRoles(
      context,
      actor,
      input.required_role_ids.filter((roleId) => !currentRoleIds.has(roleId)),
      TaskErrorMessage.UnknownRequiredRole,
    );
  }
};

export const updateTask = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateTaskInput,
): Promise<GetTaskOutput> =>
  withSpan(context, "updateTask", async () => {
    const task = await requireManageableTask(context, actor, input.task_id);
    await requireAllowedChanges(context, actor, task, input);

    const changes = getTaskChanges(task, input, actor);
    if (changes.length <= 0)
      throw new ValidationError(TaskErrorMessage.NoChange);

    const data = changes.reduce<Prisma.TaskUpdateInput>(
      (merged, change) => ({ ...merged, ...change.data }),
      {},
    );
    await context.prisma.$transaction(async (transaction) => {
      await lockTask(transaction, task.id);

      const totalData =
        input.repeatable === undefined
          ? {}
          : await getNewTotalData(
              transaction,
              task.id,
              input.repeatable,
              context.now(),
            );

      await transaction.task.update({
        where: { id: task.id },
        data: { ...data, ...totalData },
      });
    });

    await context.audit.create(changes.map((change) => change.auditEvent));

    await triggerNotificationsAfterSave(
      context,
      changes.flatMap((change) => change.notification ?? []),
    );

    return findTaskOutput(context, actor, task.id);
  });
