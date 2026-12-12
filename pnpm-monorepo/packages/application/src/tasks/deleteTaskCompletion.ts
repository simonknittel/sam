import {
  AuditEventType,
  lockSilcLedger,
  updateSilcBalances,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { requireCitizen, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ForbiddenError, NotFoundError } from "../errors.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import { findVisibleTask } from "./getTask.js";
import { findTaskOutput, type GetTaskOutput } from "./taskDetails.js";
import { TaskErrorMessage } from "./taskErrors.js";
import { lockTask } from "./taskLock.js";
import { isAllowedToUndoTaskCompletion } from "./taskRules.js";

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
      select: {
        taskId: true,
        completionists: { select: { citizenId: true } },
      },
    });
    if (!completion)
      throw new NotFoundError(TaskErrorMessage.CompletionNotFound);

    const task = await findVisibleTask(context, actor, completion.taskId);
    if (!isAllowedToUndoTaskCompletion(actor, task))
      throw new ForbiddenError(
        "Only the owner and the managers of the task and task;manage can undo a completion, and of a task with new SILC only a creator of new SILC",
      );

    const now = context.now();
    const deletedSilcTransactionIds = await context.prisma.$transaction(
      async (transaction) => {
        // The ledger lock comes first, see `lockSilcLedger()`
        await lockSilcLedger(transaction);
        await lockTask(transaction, task.id);

        // A parallel deletion of the task ran before the lock
        const lockedTask = await transaction.task.findFirst({
          where: { id: task.id, deletedAt: null },
          select: { id: true },
        });
        if (!lockedTask) throw new NotFoundError(TaskErrorMessage.NotFound);

        // A parallel undo of the same completion finds nothing here
        const { count } = await transaction.taskCompletion.updateMany({
          where: { id: input.task_completion_id, deletedAt: null },
          data: { deletedAt: now, deletedById: citizen.id },
        });
        if (count === 0)
          throw new NotFoundError(TaskErrorMessage.CompletionNotFound);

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

        /**
         * A task has never more completions than its total (see `completeTask()`
         * and `updateTask()`), thus after the undo a completed task has fewer
         * completions than its total
         */
        await transaction.task.updateMany({
          where: { id: task.id, completedAt: { not: null } },
          data: { completedAt: null },
        });

        return deletedSilcTransactions.map(({ id }) => id);
      },
    );

    await context.audit.create([
      {
        type: AuditEventType.TASK_COMPLETION_DELETED,
        data: {
          taskId: task.id,
          taskCompletionId: input.task_completion_id,
          completionistIds: completion.completionists.map(
            ({ citizenId }) => citizenId,
          ),
          deletedSilcTransactionIds,
        },
        createdById: actor.userId,
      },
    ]);

    return findTaskOutput(context, actor, task.id);
  });
