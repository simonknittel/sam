import { AppId, SearchContentType, TASK_ACCESS } from "@sam-monorepo/domain";
import { toAccessViewer } from "../../access/accessViewer.js";
import type { Actor } from "../../actor.js";
import { getVisibleTasksWhere } from "../../tasks/taskWhere.js";
import {
  toIds,
  type SearchContentDefinition,
} from "../searchContentDefinition.js";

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
  canOpenPages: () => true,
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
      isCurrent:
        task.completedAt === null &&
        task.cancelledAt === null &&
        (task.expiresAt === null || task.expiresAt > currentTime),
    }));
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
