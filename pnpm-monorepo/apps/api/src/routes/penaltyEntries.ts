import {
  createPenaltyEntryRoute,
  deletePenaltyEntryRoute,
  listPenaltyEntriesRoute,
} from "@sam-monorepo/api-contract/routes";
import {
  createPenaltyEntry,
  deletePenaltyEntry,
  listPenaltyEntries,
  type ApplicationContext,
} from "@sam-monorepo/application";
import type { FastifyInstance } from "fastify";
import { registerRoute } from "../registerRoute.js";

export const registerPenaltyEntryRoutes = (
  server: FastifyInstance,
  context: ApplicationContext,
) => {
  registerRoute(
    server,
    context,
    listPenaltyEntriesRoute,
    (routeContext, actor, { query: { direction, ...input } }) =>
      listPenaltyEntries(routeContext, actor, input, { direction }),
  );

  registerRoute(
    server,
    context,
    createPenaltyEntryRoute,
    (routeContext, actor, { body }) =>
      createPenaltyEntry(routeContext, actor, body),
  );

  registerRoute(
    server,
    context,
    deletePenaltyEntryRoute,
    (routeContext, actor, { params }) =>
      deletePenaltyEntry(routeContext, actor, params),
  );
};
