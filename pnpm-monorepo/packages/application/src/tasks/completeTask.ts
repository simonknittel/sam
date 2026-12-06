import { TaskRewardType, TaskVisibility } from "@sam-monorepo/database/browser";
import type { Prisma } from "@sam-monorepo/database/client";
import {
  AuditEventType,
  createSilcTransactionsInTransaction,
  lockSilcLedger,
  TASK_MAX_CITIZENS,
  type NewSilcTransaction,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { requireCitizen, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ConflictError, ForbiddenError, ValidationError } from "../errors.js";
import { triggerNotificationsAfterSave } from "../notifications.js";
import { idSchema } from "../pagination.js";
import {
  announceSilcTransactions,
  areActiveReceivers,
} from "../silc/silcLedger.js";
import { withSpan } from "../withSpan.js";
import { taskIdSchema } from "./getTask.js";
import { findTaskOutput, type GetTaskOutput } from "./taskDetails.js";
import { TaskErrorMessage } from "./taskErrors.js";
import { requireOpenTask } from "./taskGuards.js";
import { COMPLETION_COUNT_SELECT, lockTask } from "./taskLock.js";
import { isAllowedToManageTask } from "./taskRules.js";
import { getOpenTasksWhere } from "./taskWhere.js";

export const completeTaskInputSchema = z.object({
  task_id: taskIdSchema,
  completionist_ids: z
    .array(idSchema)
    .max(TASK_MAX_CITIZENS)
    .describe(
      "The ids of the citizens who completed the task and get the reward, for example the assignees from get_task.",
    ),
  expected_completion_count: z
    .int32()
    .min(0)
    .optional()
    .describe(
      "The completion_count from get_task. With it, the completion fails when a different completion was recorded in between, for example by a second click.",
    ),
});

export type CompleteTaskInput = z.infer<typeof completeTaskInputSchema>;

const TASK_TO_COMPLETE_SELECT = {
  id: true,
  title: true,
  visibility: true,
  repeatable: true,
  rewardType: true,
  rewardSilcValue: true,
  ...COMPLETION_COUNT_SELECT,
} as const satisfies Prisma.TaskSelect;

type TaskToComplete = Prisma.TaskGetPayload<{
  select: typeof TASK_TO_COMPLETE_SELECT;
}>;

const getRewardTransactions = (
  task: TaskToComplete,
  taskCompletionId: string,
  completionistIds: readonly string[],
  createdById: string,
): NewSilcTransaction[] => {
  if (task.rewardType === TaskRewardType.TEXT) return [];

  if (task.rewardSilcValue === null)
    throw new Error(`The SILC reward of task ${task.id} has no value`);

  const rewardSilcValue = task.rewardSilcValue;
  return completionistIds.map((receiverId) => ({
    receiverId,
    value: rewardSilcValue,
    description: `Task erfüllt: ${task.title}`,
    createdById,
    taskId: task.id,
    taskCompletionId,
  }));
};

interface CompletionState {
  readonly completedAt: Date;
  readonly isLastCompletion: boolean;
}

/**
 * The last completion closes the task. While the task stays open, the
 * completionists of a public task lose their assignment: this frees their
 * places, and they accept the task again for one more completion. The creator
 * selects the assignees of a group or personalized task, thus they stay.
 */
const updateTaskAfterCompletion = async (
  transaction: Prisma.TransactionClient,
  task: TaskToComplete,
  completionistIds: readonly string[],
  { completedAt, isLastCompletion }: CompletionState,
) => {
  if (isLastCompletion) {
    await transaction.task.update({
      where: { id: task.id },
      data: { completedAt },
    });
    return;
  }

  if (task.visibility === TaskVisibility.PUBLIC)
    await transaction.taskAssignment.deleteMany({
      where: { taskId: task.id, citizenId: { in: [...completionistIds] } },
    });
};

export const completeTask = (
  context: ApplicationContext,
  actor: Actor,
  input: CompleteTaskInput,
): Promise<GetTaskOutput> =>
  withSpan(context, "completeTask", async () => {
    const citizen = requireCitizen(actor);
    const task = await requireOpenTask(context, actor, input.task_id);

    const isAllowedToManage = isAllowedToManageTask(actor, task);
    const assigneeIds = new Set(
      task.assignments.map((assignment) => assignment.citizenId),
    );
    if (
      !isAllowedToManage &&
      !(task.canSelfComplete && assigneeIds.has(citizen.id))
    )
      throw new ForbiddenError(
        "Only the creator of the task, task;manage and the assignees of a task that they can complete themselves can complete it",
      );

    // Deduplicated since each completionist may receive the reward only once
    const completionistIds = [...new Set(input.completionist_ids)];

    // Managers may credit anyone, self-completers only the assignees
    if (
      !isAllowedToManage &&
      completionistIds.some(
        (completionistId) => !assigneeIds.has(completionistId),
      )
    )
      throw new ForbiddenError(
        "A self-completion can credit only the assignees of the task",
      );

    if (completionistIds.length <= 0)
      throw new ValidationError(TaskErrorMessage.NoCompletionist);

    // For example a different user deleted a completionist
    if (!(await areActiveReceivers(context.prisma, completionistIds)))
      throw new ConflictError(TaskErrorMessage.InactiveCompletionist);

    const completedAt = context.now();
    const completion = await context.prisma.$transaction(
      async (transaction) => {
        /**
         * The reward writes the ledger, thus the ledger lock comes first,
         * before the lock of the task row (see `lockSilcLedger()`)
         */
        await lockSilcLedger(transaction);
        await lockTask(transaction, task.id);

        /**
         * Read the task again after the lock: a write that ran before the
         * lock can have closed the task or changed the reward
         */
        const lockedTask = await transaction.task.findFirst({
          where: { AND: [{ id: task.id }, getOpenTasksWhere(completedAt)] },
          select: TASK_TO_COMPLETE_SELECT,
        });
        if (!lockedTask) throw new ConflictError(TaskErrorMessage.NotOpen);

        const previousCount = lockedTask._count.completions;
        if (
          input.expected_completion_count !== undefined &&
          input.expected_completion_count !== previousCount
        )
          throw new ConflictError(TaskErrorMessage.CompletionCountChanged);
        if (previousCount >= lockedTask.repeatable)
          throw new ConflictError(TaskErrorMessage.NotOpen);

        const { id: taskCompletionId } =
          await transaction.taskCompletion.create({
            data: {
              taskId: task.id,
              createdAt: completedAt,
              createdById: citizen.id,
              completionists: {
                createMany: {
                  data: completionistIds.map((citizenId) => ({ citizenId })),
                },
              },
            },
            select: { id: true },
          });

        const completionCount = previousCount + 1;
        await updateTaskAfterCompletion(
          transaction,
          lockedTask,
          completionistIds,
          {
            completedAt,
            isLastCompletion: completionCount >= lockedTask.repeatable,
          },
        );

        const rewardTransactions = getRewardTransactions(
          lockedTask,
          taskCompletionId,
          completionistIds,
          citizen.id,
        );
        const silcTransactionIds =
          rewardTransactions.length > 0
            ? await createSilcTransactionsInTransaction(
                transaction,
                rewardTransactions,
              )
            : [];

        return {
          id: taskCompletionId,
          completionCount,
          repeatable: lockedTask.repeatable,
          rewardType: lockedTask.rewardType,
          silcTransactionIds,
        };
      },
    );

    await context.audit.create([
      {
        type: AuditEventType.TASK_COMPLETED_V2,
        data: {
          taskId: task.id,
          taskCompletionId: completion.id,
          completionistIds,
          rewardType: completion.rewardType,
          completionCount: completion.completionCount,
          repeatable: completion.repeatable,
        },
        createdById: actor.userId,
      },
    ]);

    await Promise.all([
      announceSilcTransactions(context, completion.silcTransactionIds),
      triggerNotificationsAfterSave(context, [
        {
          type: "TaskCompleted",
          payload: { taskId: task.id, taskCompletionId: completion.id },
        },
      ]),
    ]);

    return findTaskOutput(context, actor, task.id);
  });
