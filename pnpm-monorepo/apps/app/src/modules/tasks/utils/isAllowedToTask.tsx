import { getRequestActor } from "@/modules/application";
import {
  isAllowedToManageTask as isActorAllowedToManageTask,
  isAllowedToUndoTaskCompletion as isActorAllowedToUndoTaskCompletion,
  type TaskAccessRow,
  type VisibleTask,
} from "@sam-monorepo/application";

export const isAllowedToManageTask = async (task: TaskAccessRow) =>
  isActorAllowedToManageTask(await getRequestActor(), task);

/** Like `deleteTask`: `task;delete` and the manage right of the task */
export const isAllowedToDeleteTask = async (task: TaskAccessRow) => {
  const actor = await getRequestActor();

  return (
    actor.authorize("task", "delete") && isActorAllowedToManageTask(actor, task)
  );
};

export const isAllowedToUndoTaskCompletion = async (
  task: TaskAccessRow & Pick<VisibleTask, "rewardType">,
) => isActorAllowedToUndoTaskCompletion(await getRequestActor(), task);
