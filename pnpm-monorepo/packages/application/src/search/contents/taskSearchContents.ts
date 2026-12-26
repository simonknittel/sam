import type { Prisma } from "@sam-monorepo/database/client";
import {
  AppId,
  SearchContentAge,
  SearchContentStatus,
  SearchContentType,
  TASK_ACCESS,
} from "@sam-monorepo/domain";
import { toAccessViewer } from "../../access/accessViewer.js";
import type { Actor } from "../../actor.js";
import { getTaskStatus, TaskStatus } from "../../tasks/taskRules.js";
import {
  getClosedTasksWhere,
  getOpenTasksWhere,
  getVisibleTasksWhere,
} from "../../tasks/taskWhere.js";
import {
  toIds,
  type SearchContentDefinition,
} from "../searchContentDefinition.js";

const SEARCH_CONTENT_STATUSES: Readonly<
  Record<TaskStatus, SearchContentStatus | null>
> = {
  [TaskStatus.Open]: null,
  [TaskStatus.Completed]: SearchContentStatus.Completed,
  [TaskStatus.Cancelled]: SearchContentStatus.Cancelled,
  [TaskStatus.Expired]: SearchContentStatus.Expired,
};

const TASK_AGE_FILTERS: Readonly<
  Record<SearchContentAge, (now: Date) => Prisma.TaskWhereInput>
> = {
  [SearchContentAge.Current]: getOpenTasksWhere,
  [SearchContentAge.Outdated]: getClosedTasksWhere,
};

/**
 * `getVisibleTasksWhere()` refuses an actor without a citizen, also one who
 * sees all tasks (for example in admin mode)
 */
const getSearchableTasksWhere = (actor: Actor) => {
  if (!actor.authorize("task", "read")) return null;
  if (toAccessViewer(actor, TASK_ACCESS).hasOverridePermission) return {};

  return actor.citizen ? getVisibleTasksWhere(actor) : null;
};

export const TASK_SEARCH_CONTENT: SearchContentDefinition = {
  type: SearchContentType.Task,
  appId: AppId.Tasks,
  hasMeaning: true,
  isAllOrNothing: false,
  // The pages of the tasks refuse an actor without a citizen
  canOpenPages: (actor) => actor.citizen !== null,
  loadContents: async ({ prisma, now }) => {
    const tasks = await prisma.task.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        title: true,
        description: true,
        completedAt: true,
        cancelledAt: true,
        expiresAt: true,
      },
    });
    const currentTime = now();

    return tasks.map((task) => ({
      id: task.id,
      title: task.title,
      keywords: [],
      tags: [],
      body: task.description ?? "",
      context: null,
      date: task.expiresAt,
      path: `/app/tasks/${task.id}`,
      status: SEARCH_CONTENT_STATUSES[getTaskStatus(task, currentTime)],
    }));
  },
  loadVisibleIds: async ({ prisma, now }, actor, { age }) => {
    const where = getSearchableTasksWhere(actor);
    if (!where) return [];

    return toIds(
      await prisma.task.findMany({
        where: {
          AND: [
            where,
            { deletedAt: null },
            age ? TASK_AGE_FILTERS[age](now()) : {},
          ],
        },
        select: { id: true },
      }),
    );
  },
};
