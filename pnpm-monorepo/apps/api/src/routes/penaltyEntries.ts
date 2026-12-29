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
import type { RegisterRoute } from "../registerRoute.js";

export const registerPenaltyEntryRoutes = (
  registerRoute: RegisterRoute,
  context: ApplicationContext,
) => {
  registerRoute(
    listPenaltyEntriesRoute,
    (actor, { query: { direction, ...input } }) =>
      listPenaltyEntries(context, actor, input, { direction }),
  );

  registerRoute(createPenaltyEntryRoute, (actor, { body }) =>
    createPenaltyEntry(context, actor, body),
  );

  registerRoute(deletePenaltyEntryRoute, (actor, { params }) =>
    deletePenaltyEntry(context, actor, params),
  );
};
