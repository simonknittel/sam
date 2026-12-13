import type { ApplicationContext } from "../../context.js";
import { TASK_ACCESS_SELECT } from "../../tasks/taskRules.js";
import type { Recipient } from "./recipient.js";
import { findTaskManagerReceivers } from "./taskRecipients.js";

export interface FindTaskCompletedRecipientsInput {
  readonly taskId: string;
  /**
   * Without it, the latest completion: the events of the release before the
   * completions do not have it
   */
  readonly taskCompletionId?: string;
}

export interface TaskCompletedRecipients {
  readonly task: { readonly id: string; readonly title: string };
  /** The citizen who confirmed the completion */
  readonly citizenHandle: string | null;
  /** The number of the completions until this completion */
  readonly completionCount: number;
  readonly repeatable: number;
  readonly recipients: Recipient[];
}

export const findTaskCompletedRecipients = async (
  context: ApplicationContext,
  input: FindTaskCompletedRecipientsInput,
): Promise<TaskCompletedRecipients | null> => {
  const completion = await context.prisma.taskCompletion.findFirst({
    where: {
      id: input.taskCompletionId,
      taskId: input.taskId,
      deletedAt: null,
      task: { deletedAt: null },
    },
    select: {
      createdAt: true,
      createdById: true,
      createdBy: { select: { handle: true } },
      task: {
        select: {
          id: true,
          title: true,
          repeatable: true,
          ...TASK_ACCESS_SELECT,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  if (!completion) return null;

  const [completionCount, recipients] = await Promise.all([
    context.prisma.taskCompletion.count({
      where: {
        taskId: input.taskId,
        deletedAt: null,
        createdAt: { lte: completion.createdAt },
      },
    }),
    findTaskManagerReceivers(context, completion.task, completion.createdById),
  ]);

  return {
    task: { id: completion.task.id, title: completion.task.title },
    citizenHandle: completion.createdBy?.handle ?? null,
    completionCount,
    repeatable: completion.task.repeatable,
    recipients,
  };
};
