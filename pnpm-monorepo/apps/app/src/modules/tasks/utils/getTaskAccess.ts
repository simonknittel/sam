import { getRequestActor } from "@/modules/application";
import {
  resolveTaskAccess,
  type TaskAccessRow,
} from "@sam-monorepo/application";

/** What the user may do with the managers and the owner of the task */
export const getTaskAccess = async (task: TaskAccessRow) =>
  resolveTaskAccess(await getRequestActor(), task);
