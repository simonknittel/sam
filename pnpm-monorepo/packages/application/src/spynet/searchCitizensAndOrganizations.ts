import {
  SearchContentType,
  SearchMatchKind,
  SearchPlace,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ForbiddenError } from "../errors.js";
import { findSearchHits, searchQuerySchema } from "../search/findSearchHits.js";
import { logFinishedSearch, logSearchAttempt } from "../search/searchLog.js";
import { withSpan } from "../withSpan.js";
import {
  loadSpynetSearchProfiles,
  type SpynetSearchProfile,
} from "./spynetSearchProfiles.js";

const DEFAULT_LIMIT = 10;

const MAXIMUM_LIMIT = 20;

export enum SpynetSearchInclude {
  All = "all",
  Citizens = "citizens",
  Organizations = "organizations",
}

export const searchCitizensAndOrganizationsInputSchema = z.object({
  query: searchQuerySchema,
  include: z.enum(SpynetSearchInclude).default(SpynetSearchInclude.All),
  limit: z.int().min(1).max(MAXIMUM_LIMIT).default(DEFAULT_LIMIT),
});

export interface SearchCitizensAndOrganizationsOutput {
  readonly hits: SpynetSearchProfile[];
}

const TYPES_BY_INCLUDE: Readonly<
  Record<
    SpynetSearchInclude,
    readonly (SearchContentType.Citizen | SearchContentType.Organization)[]
  >
> = {
  [SpynetSearchInclude.All]: [
    SearchContentType.Citizen,
    SearchContentType.Organization,
  ],
  [SpynetSearchInclude.Citizens]: [SearchContentType.Citizen],
  [SpynetSearchInclude.Organizations]: [SearchContentType.Organization],
};

/**
 * The search leaves out the types that the actor cannot read, and refuses when
 * no requested type is left
 */
export const searchCitizensAndOrganizations = async (
  context: ApplicationContext,
  actor: Actor,
  {
    query,
    include,
    limit,
  }: z.output<typeof searchCitizensAndOrganizationsInputSchema>,
): Promise<SearchCitizensAndOrganizationsOutput> => {
  const types = TYPES_BY_INCLUDE[include].filter((type) =>
    actor.authorize(type, "read"),
  );
  if (types.length === 0)
    throw new ForbiddenError(
      "The read permission for the requested result types is missing",
    );

  return withSpan(context, "searchCitizensAndOrganizations", async () => {
    const startedAt = performance.now();
    const attempt = { place: SearchPlace.Mcp, query };
    logSearchAttempt(context, actor, attempt);

    const hits = await findSearchHits(context, actor, {
      query,
      types,
      limit,
      match: SearchMatchKind.Exact,
    });
    const profiles = await loadSpynetSearchProfiles(context, hits);

    logFinishedSearch(context, actor, {
      ...attempt,
      exactHitCount: hits.length,
      meaningHitCount: null,
      durationMilliseconds: performance.now() - startedAt,
      openedHit: null,
    });

    return { hits: hits.flatMap(({ id }) => profiles.get(id) ?? []) };
  });
};
