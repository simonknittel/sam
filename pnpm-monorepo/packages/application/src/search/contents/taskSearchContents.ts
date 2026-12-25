import { AppId, SearchContentType, TASK_ACCESS } from "@sam-monorepo/domain";
import { toAccessViewer } from "../../access/accessViewer.js";
import type { Actor } from "../../actor.js";
import { getTaskStatus, TaskStatus } from "../../tasks/taskRules.js";
import { getVisibleTasksWhere } from "../../tasks/taskWhere.js";
import {
  toIds,
  type SearchContentDefinition,
} from "../searchContentDefinition.js";

const TASK_STATUS_TEXTS: Readonly<Record<TaskStatus, string>> = {
  [TaskStatus.Open]: "Offen",
  [TaskStatus.Completed]: "Erfüllt",
  [TaskStatus.Cancelled]: "Abgebrochen",
  [TaskStatus.Expired]: "Abgelaufen",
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

    return tasks.map((task) => {
      const status = getTaskStatus(task, currentTime);

      return {
        id: task.id,
        title: task.title,
        keywords: [],
        tags: [],
        body: task.description ?? "",
        context: TASK_STATUS_TEXTS[status],
        date: task.expiresAt,
        path: `/app/tasks/${task.id}`,
        isCurrent: status === TaskStatus.Open,
      };
    });
  },
  loadVisibleIds: async ({ prisma }, actor) => {
    const where = getSearchableTasksWhere(actor);
    if (!where) return [];

    return toIds(
      await prisma.task.findMany({
        where: { AND: [where, { deletedAt: null }] },
        select: { id: true },
      }),
    );
  },
};
