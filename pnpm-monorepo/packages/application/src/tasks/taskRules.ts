import {
  TaskRewardType,
  type Prisma,
  type Role,
  type Task,
} from "@sam-monorepo/database/client";
import {
  resolveAccess,
  TASK_ACCESS,
  type AccessCapabilities,
} from "@sam-monorepo/domain";
import {
  ACCESS_GRANT_SELECT,
  getAccessOwnerId,
  toAccessGrants,
} from "../access/accessGrantRows.js";
import { toAccessViewer } from "../access/accessViewer.js";
import type { Actor } from "../actor.js";

export enum TaskStatus {
  Open = "open",
  Completed = "completed",
  Cancelled = "cancelled",
  Expired = "expired",
}

/** The owner grant, the Manage grants and the deletion of a task */
export const TASK_ACCESS_SELECT = {
  deletedAt: true,
  accessGrants: { select: ACCESS_GRANT_SELECT },
} as const satisfies Prisma.TaskSelect;

export type TaskAccessRow = Prisma.TaskGetPayload<{
  select: typeof TASK_ACCESS_SELECT;
}>;

/**
 * The owner and the managers manage the task; only the owner and `task;manage`
 * transfer the owner. `createdById` gives no rights. A deleted task gives
 * nobody access. The task audience (who sees and accepts a task) is a
 * separate rule (see `getVisibleTasksWhere()`).
 */
export const resolveTaskAccess = (
  actor: Pick<Actor, "citizen" | "roleIds" | "authorize">,
  task: TaskAccessRow,
): AccessCapabilities =>
  resolveAccess({
    configuration: TASK_ACCESS,
    item: {
      ownerId: getAccessOwnerId(task.accessGrants),
      deletedAt: task.deletedAt,
      grants: toAccessGrants(task.accessGrants),
    },
    viewer: toAccessViewer(actor, TASK_ACCESS),
  });

/**
 * Edit, cancel, delete, assign, complete for others and undo completions. The
 * SILC reward needs `isAllowedToChangeTaskSilc()` too.
 */
export const isAllowedToManageTask = (actor: Actor, task: TaskAccessRow) =>
  resolveTaskAccess(actor, task).canManage;

/**
 * Each completion of a task with new SILC creates new SILC. Thus a change of
 * the reward or of the total, and the undo of a completion, need the
 * permission to create new SILC.
 */
export const isAllowedToChangeTaskSilc = (
  actor: Actor,
  task: Pick<Task, "rewardType">,
) =>
  task.rewardType !== TaskRewardType.NEW_SILC ||
  actor.authorize("task", "create", [
    { key: "taskRewardType", value: TaskRewardType.NEW_SILC },
  ]);

export const isAllowedToUndoTaskCompletion = (
  actor: Actor,
  task: TaskAccessRow & Pick<Task, "rewardType">,
) =>
  isAllowedToManageTask(actor, task) && isAllowedToChangeTaskSilc(actor, task);

export const hasRequiredRole = (
  requiredRoles: readonly Pick<Role, "id">[],
  roleIds: ReadonlySet<string>,
) =>
  requiredRoles.length === 0 ||
  requiredRoles.some((role) => roleIds.has(role.id));

export const isTaskUpdatable = (
  task: Pick<Task, "completedAt" | "deletedAt" | "cancelledAt" | "expiresAt">,
  now: Date,
) => {
  if (task.completedAt) return false;
  if (task.deletedAt || task.cancelledAt) return false;
  if (task.expiresAt && task.expiresAt < now) return false;

  return true;
};

/**
 * The order of the checks is the order of the closed tasks list: the
 * completion, then the cancellation, then the expiry
 */
export const getTaskStatus = (
  task: Pick<Task, "completedAt" | "cancelledAt" | "expiresAt">,
  now: Date,
): TaskStatus => {
  if (task.completedAt) return TaskStatus.Completed;
  if (task.cancelledAt) return TaskStatus.Cancelled;
  if (task.expiresAt && task.expiresAt < now) return TaskStatus.Expired;

  return TaskStatus.Open;
};
