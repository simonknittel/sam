import * as z from "zod";
import { taskListRowSchema } from "../tasks/taskListRowSchema.js";
import { ApiSurface, defineRoute, HttpMethod } from "./apiRoute.js";

export const listOwnOpenTasksRoute = defineRoute({
  operationId: "list_own_open_tasks",
  surface: ApiSurface.FirstParty,
  method: HttpMethod.Get,
  path: "/tasks/own-open",
  tag: "Tasks",
  summary: "List the open tasks that the citizen of the user accepted",
  response: z.object({ tasks: z.array(taskListRowSchema) }),
});
