import { pageQueryShape } from "../pagination.js";
import {
  createPenaltyEntryInputSchema,
  deletePenaltyEntryInputSchema,
  listPenaltyEntriesInputSchema,
  listPenaltyEntriesOutputSchema,
  penaltyEntryOutputSchema,
} from "../penaltyPoints/penaltyEntrySchemas.js";
import { ApiSurface, defineRoute, HttpMethod } from "./apiRoute.js";

const TAG = "Penalty points";

export const listPenaltyEntriesRoute = defineRoute({
  operationId: "list_penalty_entries",
  surface: ApiSurface.Public,
  method: HttpMethod.Get,
  path: "/penalty-entries",
  tag: TAG,
  summary: "List the penalty entries, the newest first",
  query: listPenaltyEntriesInputSchema.extend(pageQueryShape),
  response: listPenaltyEntriesOutputSchema,
});

export const createPenaltyEntryRoute = defineRoute({
  operationId: "create_penalty_entry",
  surface: ApiSurface.Public,
  method: HttpMethod.Post,
  path: "/penalty-entries",
  tag: TAG,
  summary: "Give penalty points to a citizen",
  successStatus: 201,
  body: createPenaltyEntryInputSchema,
  response: penaltyEntryOutputSchema,
});

export const deletePenaltyEntryRoute = defineRoute({
  operationId: "delete_penalty_entry",
  surface: ApiSurface.Public,
  method: HttpMethod.Delete,
  path: "/penalty-entries/:penalty_entry_id",
  tag: TAG,
  summary: "Delete a penalty entry",
  params: deletePenaltyEntryInputSchema,
  response: penaltyEntryOutputSchema,
});
