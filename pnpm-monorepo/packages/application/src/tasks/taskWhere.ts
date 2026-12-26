import { TaskVisibility } from "@sam-monorepo/database/browser";
import type { Prisma } from "@sam-monorepo/database/client";
import {
  AccessLevel,
  getExpiredWhere,
  getNotExpiredWhere,
  TASK_ACCESS,
  type AccessViewer,
} from "@sam-monorepo/domain";
import { buildViewerAccessGrantWhere } from "../access/accessGrantWhere.js";
import { toAccessViewer } from "../access/accessViewer.js";
import { requireCitizen, type Actor } from "../actor.js";

export const getOpenTasksWhere = (now: Date): Prisma.TaskWhereInput => ({
  cancelledAt: null,
  deletedAt: null,
  completedAt: null,
  ...getNotExpiredWhere(now),
});

/** Completed, cancelled or expired */
export const getClosedTasksWhere = (now: Date): Prisma.TaskWhereInput => ({
  deletedAt: null,
  OR: [
    { completedAt: { not: null } },
    { cancelledAt: { not: null } },
    getExpiredWhere(now),
  ],
});

/**
 * The owner and the Manage grants of `resolveTaskAccess()`, without the
 * override permission and without the deletion. The levels from Manage up
 * include the owner grant.
 */
const buildTaskManagerWhere = (
  viewer: Pick<AccessViewer, "citizenId" | "roleIds">,
): Prisma.TaskWhereInput => ({
  accessGrants: {
    some: buildViewerAccessGrantWhere(TASK_ACCESS, viewer, AccessLevel.Manage),
  },
});

/**
 * The tasks that the actor manages: the database filter of
 * `isAllowedToManageTask()`, from the same definition. A deleted task has no
 * managers, also not for `task;manage`.
 */
export const buildManagedTasksWhere = (
  actor: Pick<Actor, "citizen" | "roleIds" | "authorize">,
): Prisma.TaskWhereInput => {
  const viewer = toAccessViewer(actor, TASK_ACCESS);
  if (viewer.hasOverridePermission) return { deletedAt: null };

  return { deletedAt: null, ...buildTaskManagerWhere(viewer) };
};

/**
 * The tasks that the actor manages as the owner or through a Manage grant (of
 * the citizen or of a role), without `task;manage`: the list filter of the
 * own tasks
 */
export const buildOwnManagedTasksWhere = (
  actor: Pick<Actor, "citizen" | "roleIds" | "authorize">,
): Prisma.TaskWhereInput =>
  buildTaskManagerWhere(toAccessViewer(actor, TASK_ACCESS));

/**
 * The tasks the actor may see, as a Prisma where fragment. The filter is
 * part of each task query: a filter after the query would make a page or a
 * "latest 5" list shorter than its size.
 *
 * The required roles compare with the effective roles of the citizen: an
 * inherited role counts, and a role with levels counts only at its maximum
 * level.
 *
 * The task features need a citizen: the visibility and the assignments use
 * it.
 */
export const getVisibleTasksWhere = (actor: Actor): Prisma.TaskWhereInput => {
  const citizenId = requireCitizen(actor).id;
  const viewer = toAccessViewer(actor, TASK_ACCESS);

  if (viewer.hasOverridePermission) return {};

  return {
    OR: [
      /** The owner and the managers see the task they manage */
      buildTaskManagerWhere(viewer),
      {
        completions: {
          some: { deletedAt: null, completionists: { some: { citizenId } } },
        },
      },
      { assignments: { some: { citizenId } } },
      /**
       * A task with required roles that is hidden for other roles is
       * visible only to these roles, also if it is public.
       */
      {
        hiddenForOtherRoles: true,
        requiredRoles: { some: { id: { in: Array.from(actor.roleIds) } } },
      },
      {
        visibility: TaskVisibility.PUBLIC,
        OR: [{ hiddenForOtherRoles: false }, { requiredRoles: { none: {} } }],
      },
    ],
  };
};
