import { TaskRewardType } from "@sam-monorepo/database/browser";
import {
  AuditEventType,
  lockSilcLedger,
  updateSilcBalances,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { requireCitizen, requirePermission, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ForbiddenError, NotFoundError } from "../errors.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import { findVisibleTask } from "./getTask.js";
import { findTaskOutput, type GetTaskOutput } from "./taskDetails.js";
import { TaskErrorMessage } from "./taskErrors.js";
import { COMPLETION_COUNT_SELECT, lockTask } from "./taskLock.js";
import { isAllowedToManageTask } from "./taskRules.js";

export const deleteTaskCompletionInputSchema = z.object({
  task_completion_id: idSchema.describe(
    "The id of the completion, from the completions of get_task.",
  ),
});

export type DeleteTaskCompletionInput = z.infer<
  typeof deleteTaskCompletionInputSchema
>;

/**
 * The undo of a wrong completion. The completion stays as a deleted row. Its
 * SILC rewards are deleted like a manual deletion of a booking. A completed
 * task that has fewer completions than its total after the undo is open
 * again. The assignments that the completion removed stay removed.
 */
export const deleteTaskCompletion = (
  context: ApplicationContext,
  actor: Actor,
  input: DeleteTaskCompletionInput,
): Promise<GetTaskOutput> =>
  withSpan(context, "deleteTaskCompletion", async () => {
    const citizen = requireCitizen(actor);

    const completion = await context.prisma.taskCompletion.findFirst({
      where: { id: input.task_completion_id, deletedAt: null },
      select: { taskId: true },
    });
    if (!completion)
      throw new NotFoundError(TaskErrorMessage.CompletionNotFound);

    const task = await findVisibleTask(context, actor, completion.taskId);
    if (!isAllowedToManageTask(actor, task))
      throw new ForbiddenError(
        "Only the creator of the task and task;manage can undo a completion",
      );
    // The undo changes the new SILC of the task, like a change of the reward
    if (task.rewardType === TaskRewardType.NEW_SILC)
      requirePermission(actor, "task", "create", [
        { key: "taskRewardType", value: TaskRewardType.NEW_SILC },
      ]);

    const now = context.now();
    const deleted = await context.prisma.$transaction(async (transaction) => {
      // The ledger lock comes first, see `lockSilcLedger()`
      await lockSilcLedger(transaction);
      await lockTask(transaction, task.id);

      // A parallel undo of the same completion finds nothing here
      const { count } = await transaction.taskCompletion.updateMany({
        where: { id: input.task_completion_id, deletedAt: null },
        data: { deletedAt: now, deletedById: citizen.id },
      });
      if (count === 0)
        throw new NotFoundError(TaskErrorMessage.CompletionNotFound);

      const completionists = await transaction.taskCompletionist.findMany({
        where: { taskCompletionId: input.task_completion_id },
        select: { citizenId: true },
      });

      const deletedSilcTransactions =
        await transaction.silcTransaction.updateManyAndReturn({
          where: {
            taskCompletionId: input.task_completion_id,
            deletedAt: null,
          },
          data: { deletedAt: now, deletedById: citizen.id },
          select: { id: true, receiverId: true },
        });
      if (deletedSilcTransactions.length > 0)
        await updateSilcBalances(
          transaction,
          deletedSilcTransactions.map(({ receiverId }) => receiverId),
        );

      const { completedAt, repeatable, _count } =
        await transaction.task.findUniqueOrThrow({
          where: { id: task.id },
          select: {
            completedAt: true,
            repeatable: true,
            ...COMPLETION_COUNT_SELECT,
          },
        });
      if (completedAt && _count.completions < repeatable)
        await transaction.task.update({
          where: { id: task.id },
          data: { completedAt: null },
        });

      return {
        completionistIds: completionists.map(({ citizenId }) => citizenId),
        silcTransactionIds: deletedSilcTransactions.map(({ id }) => id),
      };
    });

    await context.audit.create([
      {
        type: AuditEventType.TASK_COMPLETION_DELETED,
        data: {
          taskId: task.id,
          taskCompletionId: input.task_completion_id,
          completionistIds: deleted.completionistIds,
          deletedSilcTransactionIds: deleted.silcTransactionIds,
        },
        createdById: actor.userId,
      },
    ]);

    return findTaskOutput(context, actor, task.id);
  });
