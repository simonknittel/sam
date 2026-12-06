import {
  TaskRewardType,
  type Role,
  type Task,
} from "@sam-monorepo/database/client";
import type { Actor } from "../actor.js";

export enum TaskStatus {
  Open = "open",
  Completed = "completed",
  Cancelled = "cancelled",
  Expired = "expired",
}

export const isAllowedToManageTask = (
  actor: Actor,
  task: Pick<Task, "createdById">,
) =>
  task.createdById === actor.citizen?.id || actor.authorize("task", "manage");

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
  task: Pick<Task, "createdById" | "rewardType">,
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
