import {
  AuditEventType,
  SearchContentType,
  SearchMatchKind,
  SearchPlace,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import { searchQuerySchema } from "./findSearchHits.js";
import { logFinishedSearch } from "./logFinishedSearch.js";

const MAXIMUM_HIT_COUNT = 100;
const MAXIMUM_DURATION_MILLISECONDS = 60_000;
const MAXIMUM_TEXT_LENGTH = 500;

const hitCountSchema = z.int().min(0).max(MAXIMUM_HIT_COUNT);

/** The browser sends all values, thus use them only for the analytics */
export const recordFinishedSearchInputSchema = z.object({
  place: z.enum(SearchPlace).exclude(["Mcp"]),
  query: searchQuerySchema,
  /** The filter of the user. Null: the search was in all types. */
  type: z.enum(SearchContentType).nullable().default(null),
  exactHitCount: hitCountSchema,
  meaningHitCount: hitCountSchema.nullable(),
  durationMilliseconds: z.number().min(0).max(MAXIMUM_DURATION_MILLISECONDS),
  openedHit: z
    .object({
      type: z.enum(SearchContentType),
      title: z.string().max(MAXIMUM_TEXT_LENGTH),
      path: z.string().startsWith("/app/").max(MAXIMUM_TEXT_LENGTH),
      match: z.enum(SearchMatchKind),
      position: z.int().min(1).max(MAXIMUM_HIT_COUNT),
    })
    .nullable(),
});

export type RecordFinishedSearchInput = z.output<
  typeof recordFinishedSearchInputSchema
>;

/**
 * For the searches of the web app, when the user opens a hit or closes the
 * search: one record for each search and not one for each letter. The MCP
 * server writes the events of its searches itself.
 */
export const recordFinishedSearch = (
  context: ApplicationContext,
  actor: Actor,
  { type, ...search }: RecordFinishedSearchInput,
): Promise<void> =>
  withSpan(context, "recordFinishedSearch", async () => {
    const types = type ? [type] : undefined;
    logFinishedSearch(context, actor, { ...search, types });

    await context.audit.create([
      {
        type: AuditEventType.CONTENT_SEARCHED,
        data: {
          arguments: {
            query: search.query,
            place: search.place,
            // The same name as in the arguments of the MCP tool `search`
            ...(types && { types }),
          },
        },
        createdById: actor.userId,
      },
    ]);
  });
