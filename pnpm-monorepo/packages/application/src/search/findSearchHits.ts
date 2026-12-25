import {
  SEARCH_QUERY_MAXIMUM_LENGTH,
  SEARCH_QUERY_MINIMUM_LENGTH,
  SearchMatchKind,
  type SearchContentType,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type {
  ApplicationContext,
  SearchEngine,
  SearchEngineHit,
  SearchEngineScope,
} from "../context.js";
import { ConflictError } from "../errors.js";
import { withSpan } from "../withSpan.js";
import type { SearchContentDefinition } from "./searchContentDefinition.js";
import { SEARCH_CONTENT_DEFINITIONS } from "./searchContentDefinitions.js";

export const searchQuerySchema = z
  .string()
  .trim()
  .min(SEARCH_QUERY_MINIMUM_LENGTH)
  .max(SEARCH_QUERY_MAXIMUM_LENGTH);

export const DEFAULT_EXACT_HITS = 10;

export const MAXIMUM_EXACT_HITS = 50;

/** A longer list contains too many hits that do not fit */
export const MAXIMUM_MEANING_HITS = 5;

export interface LinkedSearchHit extends SearchEngineHit {
  readonly match: SearchMatchKind;
}

export interface SearchHit extends Omit<LinkedSearchHit, "path"> {
  /** Null when the actor can see the item, but not open its page */
  readonly path: string | null;
}

export interface FindSearchHitsInput {
  readonly query: string;
  readonly match: SearchMatchKind;
  /** Without it, all types that a search of all apps finds */
  readonly types?: readonly SearchContentType[];
  readonly limit?: number;
}

export const requireSearchEngine = (
  context: Pick<ApplicationContext, "searchEngine">,
): SearchEngine => {
  if (!context.searchEngine)
    throw new ConflictError("The search is not configured");

  return context.searchEngine;
};

const canOpenPagesOfType = (actor: Actor, type: SearchContentType) =>
  SEARCH_CONTENT_DEFINITIONS.some(
    (definition) => definition.type === type && definition.canOpenPages(actor),
  );

type VisibleIds = ReadonlyMap<SearchContentDefinition, ReadonlySet<string>>;

/**
 * A type whose ids do not load is not in the result, thus an error in one app
 * does not stop the search of the others
 */
const loadVisibleIds = async (
  context: ApplicationContext,
  actor: Actor,
  definitions: readonly SearchContentDefinition[],
): Promise<VisibleIds> => {
  const results = await Promise.allSettled(
    definitions.map(
      async (definition) =>
        [
          definition,
          new Set((await definition.loadVisibleIds?.(context, actor)) ?? []),
        ] as const,
    ),
  );

  const errors = results.flatMap((result, index) => {
    if (result.status === "fulfilled") return [];

    const reason: unknown = result.reason;
    context.log.error("The search cannot load the visible items of a type", {
      type: definitions[index]?.type,
      errorName: reason instanceof Error ? reason.name : typeof reason,
    });

    return [reason];
  });
  if (errors.length > 0 && errors.length === definitions.length)
    throw errors[0];

  return new Map(
    results.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    ),
  );
};

const toScope = (visibleIds: VisibleIds): SearchEngineScope => {
  const visible = [...visibleIds].filter(([, ids]) => ids.size > 0);

  return {
    types: visible
      .filter(([definition]) => definition.isAllOrNothing)
      .map(([definition]) => definition.type),
    ids: visible
      .filter(([definition]) => !definition.isAllOrNothing)
      .flatMap(([, ids]) => [...ids]),
  };
};

export const findEngineHits = async (
  engine: SearchEngine,
  match: SearchMatchKind,
  request: Parameters<SearchEngine["findExact"]>[0],
): Promise<SearchEngineHit[]> => {
  switch (match) {
    case SearchMatchKind.Exact:
      return engine.findExact(request);

    case SearchMatchKind.Meaning:
      return engine.findByMeaning({
        ...request,
        limit: Math.min(request.limit, MAXIMUM_MEANING_HITS),
      });

    default:
      throw new Error(`Unknown search match: ${match satisfies never}`);
  }
};

const findHits = async (
  context: ApplicationContext,
  actor: Actor,
  { query, match, types, limit = DEFAULT_EXACT_HITS }: FindSearchHitsInput,
  canFind: (definition: SearchContentDefinition) => boolean = () => true,
): Promise<LinkedSearchHit[]> => {
  const engine = requireSearchEngine(context);
  const definitions = SEARCH_CONTENT_DEFINITIONS.filter(
    (definition) =>
      definition.loadVisibleIds !== null &&
      (types === undefined || types.includes(definition.type)) &&
      (match === SearchMatchKind.Exact || definition.hasMeaning) &&
      canFind(definition),
  );
  const visibleIds = await loadVisibleIds(context, actor, definitions);

  const hits = await findEngineHits(engine, match, {
    query,
    scope: toScope(visibleIds),
    limit,
  });

  return hits.flatMap((hit) => {
    const definition = definitions.find(({ type }) => type === hit.type);

    // Never trust the index: it can contain items that are deleted
    return definition && visibleIds.get(definition)?.has(hit.id)
      ? [{ ...hit, match }]
      : [];
  });
};

/**
 * The hits that the actor can see, the best match first. PostgreSQL gives the
 * ids of the visible items for each search, thus a deletion and a lost
 * permission apply at once, also when the search index is older.
 */
export const findSearchHits = (
  context: ApplicationContext,
  actor: Actor,
  input: FindSearchHitsInput,
): Promise<SearchHit[]> =>
  withSpan(context, "findSearchHits", async () => {
    const hits = await findHits(context, actor, input);

    return hits.map((hit) => ({
      ...hit,
      path: canOpenPagesOfType(actor, hit.type) ? hit.path : null,
    }));
  });

/**
 * `findSearchHits()` for the web app, where a hit is a link: only the items
 * whose page the actor can open
 */
export const findLinkedSearchHits = (
  context: ApplicationContext,
  actor: Actor,
  input: FindSearchHitsInput,
): Promise<LinkedSearchHit[]> =>
  withSpan(context, "findLinkedSearchHits", () =>
    findHits(context, actor, input, ({ canOpenPages }) => canOpenPages(actor)),
  );
