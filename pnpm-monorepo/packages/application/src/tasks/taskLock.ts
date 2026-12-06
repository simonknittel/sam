import type { Prisma } from "@sam-monorepo/database/client";

/**
 * Locks the row of the task until the end of the transaction. A parallel
 * write of the task (a completion, the undo of a completion, a cancellation
 * or a change of the total) waits for the lock. Thus the number of the
 * completions that the transaction reads after the lock stays correct until
 * the commit.
 */
export const lockTask = async (
  transaction: Prisma.TransactionClient,
  taskId: string,
) => {
  await transaction.$queryRaw`SELECT 1 FROM "Task" WHERE "id" = ${taskId} FOR UPDATE`;
};

/** The completions that are not deleted count */
export const COMPLETION_COUNT_SELECT = {
  _count: { select: { completions: { where: { deletedAt: null } } } },
} as const satisfies Prisma.TaskSelect;
