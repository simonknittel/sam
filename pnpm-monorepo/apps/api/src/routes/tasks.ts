import { listOwnOpenTasksRoute } from "@sam-monorepo/api-contract/routes";
import {
  findOwnOpenTaskRows,
  type ApplicationContext,
} from "@sam-monorepo/application";
import type { RegisterRoute } from "../registerRoute.js";

export const registerTaskRoutes = (
  registerRoute: RegisterRoute,
  context: ApplicationContext,
) => {
  registerRoute(listOwnOpenTasksRoute, async (actor) => ({
    tasks: await findOwnOpenTaskRows(context, actor),
  }));
};
