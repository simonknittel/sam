import type { Prisma } from "@sam-monorepo/database/client";
import { ACCESS_GRANT_SELECT } from "../access/accessGrantRows.js";
import { CITIZEN_REFERENCE_SELECT } from "../citizenReference.js";
import { TASK_ACCESS_SELECT } from "./taskRules.js";

/** The completions that are not deleted count */
export const COMPLETION_COUNT_SELECT = {
  _count: { select: { completions: { where: { deletedAt: null } } } },
} as const satisfies Prisma.TaskSelect;

/**
 * The list queries of the app serialize their rows into the client component
 * `Task`, thus the Markdown description and the reward configuration, which no
 * list renders, stay on the server. The visibility of a task is decided in the
 * query (see `getVisibleTasksWhere`).
 */
export const TASK_LIST_SELECT = {
  id: true,
  title: true,
  createdAt: true,
  completedAt: true,
  expiresAt: true,
  repeatable: true,
  cancelledAt: true,
  deletedAt: true,
  assignments: {
    select: {
      citizenId: true,
      citizen: { select: CITIZEN_REFERENCE_SELECT },
    },
  },
  ...COMPLETION_COUNT_SELECT,
} as const satisfies Prisma.TaskSelect;

export type TaskListRow = Prisma.TaskGetPayload<{
  select: typeof TASK_LIST_SELECT;
}>;

/**
 * A list row of the use cases: the fields of `TASK_LIST_SELECT` and the
 * fields of the list items of the MCP tools. The app keeps only the fields
 * of `TASK_LIST_SELECT` (`toTaskListRow()`) before a row goes to the client.
 */
export const TASK_LIST_ITEM_SELECT = {
  ...TASK_LIST_SELECT,
  description: true,
  rewardType: true,
  rewardSilcValue: true,
  rewardTypeTextValue: true,
  visibility: true,
  createdBy: { select: CITIZEN_REFERENCE_SELECT },
} as const satisfies Prisma.TaskSelect;

export type TaskListItemRow = Prisma.TaskGetPayload<{
  select: typeof TASK_LIST_ITEM_SELECT;
}>;

export const toTaskListRow = ({
  id,
  title,
  createdAt,
  completedAt,
  expiresAt,
  repeatable,
  cancelledAt,
  deletedAt,
  assignments,
  _count,
}: TaskListItemRow): TaskListRow => ({
  id,
  title,
  createdAt,
  completedAt,
  expiresAt,
  repeatable,
  cancelledAt,
  deletedAt,
  assignments,
  _count,
});

export const TASK_COMPLETION_SELECT = {
  id: true,
  createdAt: true,
  createdBy: { select: CITIZEN_REFERENCE_SELECT },
  completionists: { select: { citizen: { select: CITIZEN_REFERENCE_SELECT } } },
} as const satisfies Prisma.TaskCompletionSelect;

export type TaskCompletionRow = Prisma.TaskCompletionGetPayload<{
  select: typeof TASK_COMPLETION_SELECT;
}>;

export const TASK_DETAILS_SELECT = {
  id: true,
  title: true,
  description: true,
  visibility: true,
  assignmentLimit: true,
  canSelfComplete: true,
  hiddenForOtherRoles: true,
  repeatable: true,
  rewardType: true,
  rewardSilcValue: true,
  rewardTypeTextValue: true,
  createdAt: true,
  expiresAt: true,
  completedAt: true,
  cancelledAt: true,
  ...TASK_ACCESS_SELECT,
  /** The task page shows the owner and the citizens of the Manage grants */
  owner: { select: CITIZEN_REFERENCE_SELECT },
  accessGrants: {
    select: {
      ...ACCESS_GRANT_SELECT,
      granteeCitizen: { select: CITIZEN_REFERENCE_SELECT },
    },
  },
  assignments: {
    select: {
      id: true,
      citizenId: true,
      citizen: { select: CITIZEN_REFERENCE_SELECT },
    },
  },
  requiredRoles: { select: { id: true } },
  completions: {
    where: { deletedAt: null },
    select: TASK_COMPLETION_SELECT,
    orderBy: { createdAt: "desc" },
  },
  createdBy: { select: CITIZEN_REFERENCE_SELECT },
} as const satisfies Prisma.TaskSelect;

export type TaskDetailsRow = Prisma.TaskGetPayload<{
  select: typeof TASK_DETAILS_SELECT;
}>;
