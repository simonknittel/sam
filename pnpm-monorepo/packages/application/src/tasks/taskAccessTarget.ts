import { AccessItemKind, TASK_ACCESS } from "@sam-monorepo/domain";
import { toAccessGrants } from "../access/accessGrantRows.js";
import { replaceAccessGrantsInTransaction } from "../access/accessGrantWrites.js";
import type { AccessTarget } from "../access/accessTarget.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ConflictError, rethrowRecordNotFound } from "../errors.js";
import { findVisibleTask } from "./getTask.js";
import { TaskErrorMessage } from "./taskErrors.js";
import { isTaskUpdatable, resolveTaskAccess } from "./taskRules.js";

/**
 * The owner and the managers change the managers; the owner and the
 * `task;manage` holders transfer the owner. Only an open task changes, like
 * its other fields.
 *
 * @throws NotFoundError when the actor cannot see the task
 */
export const loadTaskAccessTarget = async (
  context: ApplicationContext,
  actor: Actor,
  taskId: string,
): Promise<AccessTarget> => {
  const task = await findVisibleTask(context, actor, taskId);
  const permissions = resolveTaskAccess(actor, task);
  const item = { kind: AccessItemKind.Task, id: task.id };

  const requireOpen = () => {
    if (!isTaskUpdatable(task, context.now()))
      throw new ConflictError(TaskErrorMessage.NotOpen);

    return Promise.resolve();
  };

  return {
    configuration: TASK_ACCESS,
    grants: toAccessGrants(task.accessGrants),
    hasOwner: true,
    ownerId: task.ownerId,
    canChangeAccess: permissions.canChangeAccess,
    canTransferOwner: permissions.canTransferOwner,
    auditScope: {},
    positionIds: new Set(),
    validateGrants: requireOpen,
    validateOwner: requireOpen,
    writeGrants: (grants) =>
      context.prisma.$transaction((transaction) =>
        replaceAccessGrantsInTransaction(
          transaction,
          item,
          grants,
          actor.citizen?.id ?? null,
        ),
      ),
    writeOwner: async (transaction, ownerId) => {
      await rethrowRecordNotFound(
        () =>
          transaction.task.update({
            where: { id: task.id, deletedAt: null },
            data: { ownerId },
            select: { id: true },
          }),
        TaskErrorMessage.NotFound,
      );
    },
  };
};
