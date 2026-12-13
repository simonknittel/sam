import { ReadMarkerSubject } from "@sam-monorepo/domain";
import { getAccessOwner } from "../access/accessGrantRows.js";
import { toAccessManagerRows } from "../access/accessManagerRows.js";
import type { Actor } from "../actor.js";
import {
  toCitizenReference,
  toCitizenReferences,
  type CitizenReference,
} from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";
import { buildUnreadWhere } from "../readMarkers/unreadWhere.js";
import { isRoleVisible } from "../roles/roleVisibility.js";
import { findNewTaskIds } from "./findNewTaskIds.js";
import {
  TASK_DETAILS_SELECT,
  type TaskCompletionRow,
  type TaskDetailsRow,
} from "./taskListSelect.js";
import { toTaskListItem, type TaskListItem } from "./taskOutput.js";
import {
  hasRequiredRole,
  isAllowedToManageTask,
  isTaskUpdatable,
} from "./taskRules.js";

export interface TaskRoleReference {
  readonly id: string;
  readonly name: string;
}

export interface TaskCompletionOutput {
  readonly id: string;
  readonly completed_at: string;
  /** The citizen who confirmed the completion. Null when unknown or deleted. */
  readonly confirmed_by: CitizenReference | null;
  /** The citizens who got the reward, without the deleted citizens */
  readonly completionists: CitizenReference[];
}

export interface GetTaskOutput extends TaskListItem {
  /** Null without an owner, or when the owner is deleted */
  readonly owner: CitizenReference | null;
  /** The citizens of the Manage grants, without the owner */
  readonly managers: CitizenReference[];
  /** The roles of the Manage grants: their members manage the task */
  readonly manager_role_ids: string[];
  /** The completions that are not deleted, the newest first */
  readonly completions: TaskCompletionOutput[];
  /** The number of `completions` */
  readonly completion_count: number;
  /** Only the roles that the user can see */
  readonly required_roles: TaskRoleReference[];
  /** Whether the user has one of the required roles, or no role is required */
  readonly has_required_role: boolean;
  /** Whether the user can change, complete and cancel the task */
  readonly can_manage: boolean;
  /** Whether the task is still open, thus it can change */
  readonly is_updatable: boolean;
  /**
   * The total of the completions that the task can get. The task stays open
   * until it has this number of completions.
   */
  readonly repeatable: number;
  /** See `getVisibleTasksWhere()` */
  readonly hidden_for_other_roles: boolean;
  readonly assignment_limit: number | null;
}

const toTaskCompletionOutput = (
  completion: TaskCompletionRow,
): TaskCompletionOutput => ({
  id: completion.id,
  completed_at: completion.createdAt.toISOString(),
  confirmed_by: toCitizenReference(completion.createdBy),
  completionists: toCitizenReferences(
    completion.completionists.map((completionist) => completionist.citizen),
  ),
});

export type VisibleTask = TaskDetailsRow & {
  /**
   * The role rule of the self-assignment, with the effective roles of the
   * citizen of the actor
   */
  readonly hasCurrentUserRequiredRole: boolean;
};

export const toVisibleTask = (
  actor: Actor,
  task: TaskDetailsRow,
): VisibleTask => ({
  ...task,
  hasCurrentUserRequiredRole: hasRequiredRole(
    task.requiredRoles,
    actor.roleIds,
  ),
});

/** The app shows only these roles (see the role badges) */
const findReadableRoles = async (
  context: ApplicationContext,
  actor: Actor,
  roleIds: ReadonlySet<string>,
): Promise<TaskRoleReference[]> => {
  const readableRoleIds = [...roleIds].filter((roleId) =>
    isRoleVisible(actor, roleId),
  );
  if (readableRoleIds.length <= 0) return [];

  return context.prisma.role.findMany({
    where: { id: { in: readableRoleIds } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
};

export const toTaskOutputs = async (
  context: ApplicationContext,
  actor: Actor,
  tasks: readonly VisibleTask[],
): Promise<GetTaskOutput[]> => {
  const now = context.now();
  const unreadWhere = buildUnreadWhere(actor, ReadMarkerSubject.Task);
  const [newTaskIdList, readableRoles] = await Promise.all([
    unreadWhere
      ? findNewTaskIds(
          context.prisma,
          tasks.map((task) => task.id),
          unreadWhere,
          now,
        )
      : [],
    findReadableRoles(
      context,
      actor,
      new Set(tasks.flatMap((task) => task.requiredRoles.map(({ id }) => id))),
    ),
  ]);
  const newTaskIds = new Set(newTaskIdList);

  return tasks.map((task) => {
    const requiredRoleIds = new Set(task.requiredRoles.map(({ id }) => id));
    const managers = toAccessManagerRows(task.accessGrants);

    return {
      ...toTaskListItem(task, { actor, now, isNew: newTaskIds.has(task.id) }),
      owner: toCitizenReference(getAccessOwner(task.accessGrants)),
      managers: toCitizenReferences(managers.citizens),
      manager_role_ids: managers.roleIds,
      completions: task.completions.map(toTaskCompletionOutput),
      completion_count: task.completions.length,
      required_roles: readableRoles.filter((role) =>
        requiredRoleIds.has(role.id),
      ),
      has_required_role: task.hasCurrentUserRequiredRole,
      can_manage: isAllowedToManageTask(actor, task),
      is_updatable: isTaskUpdatable(task, now),
      repeatable: task.repeatable,
      hidden_for_other_roles: task.hiddenForOtherRoles,
      assignment_limit: task.assignmentLimit,
    };
  });
};

/**
 * The write checked the access before, thus this function does not check it
 * again
 */
export const findTaskOutput = async (
  context: ApplicationContext,
  actor: Actor,
  taskId: string,
): Promise<GetTaskOutput> => {
  const task = await context.prisma.task.findUniqueOrThrow({
    where: { id: taskId },
    select: TASK_DETAILS_SELECT,
  });
  const [output] = await toTaskOutputs(context, actor, [
    toVisibleTask(actor, task),
  ]);

  return output!;
};
