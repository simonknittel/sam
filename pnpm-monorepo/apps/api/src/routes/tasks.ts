import { listOwnOpenTasksRoute } from "@sam-monorepo/api-contract/routes";
import {
  findOwnOpenTaskRows,
  type ApplicationContext,
} from "@sam-monorepo/application";
import type { FastifyInstance } from "fastify";
import { registerRoute } from "../registerRoute.js";

export const registerTaskRoutes = (
  server: FastifyInstance,
  context: ApplicationContext,
) => {
  registerRoute(
    server,
    context,
    listOwnOpenTasksRoute,
    async (routeContext, actor) => ({
      tasks: await findOwnOpenTaskRows(routeContext, actor),
    }),
  );
};
