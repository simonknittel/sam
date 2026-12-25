import {
  getOrganizationLogoUrl,
  SEARCH_QUERY_MAXIMUM_LENGTH,
  SEARCH_QUERY_MINIMUM_LENGTH,
  SearchContentType,
  SearchMatchKind,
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

interface VisibleSearchHit extends SearchEngineHit {
  readonly match: SearchMatchKind;
}

interface SearchHitIcon {
  readonly id: string;
  readonly mimeType: string;
}

export interface LinkedSearchHit extends VisibleSearchHit {
  /** Null for the other types and for an organization without a logo */
  readonly logoUrl: string | null;
  /** The upload with the icon of a wiki page, a role or the ship manufacturer */
  readonly icon: SearchHitIcon | null;
}

export interface SearchHit extends Omit<VisibleSearchHit, "path"> {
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
export const loadVisibleIds = async (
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
): Promise<VisibleSearchHit[]> => {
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

interface SearchHitPictures {
  readonly logos: ReadonlyMap<string, string | null>;
  readonly icons: ReadonlyMap<string, SearchHitIcon | null>;
}

const loadPictures = async (
  { prisma }: ApplicationContext,
  hits: readonly VisibleSearchHit[],
): Promise<SearchHitPictures> => {
  const getIds = (type: SearchContentType) =>
    hits.filter((hit) => hit.type === type).map(({ id }) => id);
  const organizationIds = getIds(SearchContentType.Organization);
  const wikiPageIds = getIds(SearchContentType.WikiPage);
  const roleIds = getIds(SearchContentType.Role);
  const variantIds = getIds(SearchContentType.ShipVariant);
  const uploadSelect = { select: { id: true, mimeType: true } } as const;
  const iconSelect = { id: true, icon: uploadSelect } as const;

  const [organizations, wikiPages, roles, variants] = await Promise.all([
    organizationIds.length > 0
      ? prisma.organization.findMany({
          where: { id: { in: organizationIds } },
          select: { id: true, logo: true },
        })
      : [],
    wikiPageIds.length > 0
      ? prisma.wikiPage.findMany({
          where: { id: { in: wikiPageIds } },
          select: iconSelect,
        })
      : [],
    roleIds.length > 0
      ? prisma.role.findMany({
          where: { id: { in: roleIds } },
          select: iconSelect,
        })
      : [],
    variantIds.length > 0
      ? prisma.variant.findMany({
          where: { id: { in: variantIds } },
          select: {
            id: true,
            series: {
              select: { manufacturer: { select: { image: uploadSelect } } },
            },
          },
        })
      : [],
  ]);

  return {
    logos: new Map(organizations.map(({ id, logo }) => [id, logo])),
    icons: new Map([
      ...[...wikiPages, ...roles].map(({ id, icon }) => [id, icon] as const),
      ...variants.map(
        ({ id, series }) => [id, series.manufacturer.image] as const,
      ),
    ]),
  };
};

/**
 * `findSearchHits()` for the web app, where a hit is a link with a picture:
 * only the items whose page the actor can open
 */
export const findLinkedSearchHits = (
  context: ApplicationContext,
  actor: Actor,
  input: FindSearchHitsInput,
): Promise<LinkedSearchHit[]> =>
  withSpan(context, "findLinkedSearchHits", async () => {
    const hits = await findHits(context, actor, input, ({ canOpenPages }) =>
      canOpenPages(actor),
    );
    const { logos, icons } = await loadPictures(context, hits);

    return hits.map((hit) => ({
      ...hit,
      logoUrl: getOrganizationLogoUrl(logos.get(hit.id) ?? null),
      icon: icons.get(hit.id) ?? null,
    }));
  });
