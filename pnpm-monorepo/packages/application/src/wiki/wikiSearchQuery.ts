import type { Prisma } from "@sam-monorepo/database/client";
import {
  wikiContainerColumns,
  WikiScopeKind,
  type SearchMatchKind,
} from "@sam-monorepo/domain";
import type { ApplicationContext, SearchEngineHit } from "../context.js";
import {
  findEngineHits,
  requireSearchEngine,
} from "../search/findSearchHits.js";
import type { WikiSharedContextPage } from "./wikiContext.js";
import type { WikiScope } from "./wikiScope.js";

const MAXIMUM_WIKI_SEARCH_TAGS = 5;

const toWikiTagsWhere = (scope: WikiScope): Prisma.WikiTagWhereInput => {
  switch (scope.kind) {
    case WikiScopeKind.Wiki:
      return wikiContainerColumns(null);

    case WikiScopeKind.Briefing:
      return wikiContainerColumns(scope.container);

    /**
     * Only the tags of the pages of the subtree. A tag links to the global
     * wiki, whose tag page shows all readable pages.
     */
    case WikiScopeKind.Variant:
      return {
        ...wikiContainerColumns(null),
        pages: { some: { pageId: { in: [...scope.subtreePageIds] } } },
      };

    default:
      throw new Error(`Unknown wiki scope: ${scope satisfies never}`);
  }
};

/** Prisma does not escape the wildcards of the LIKE pattern */
const escapeLikePattern = (word: string) => word.replace(/[\\%_]/g, "\\$&");

/**
 * The tags whose name contains each word of the query. The search index does
 * not contain the tags as items of their own.
 *
 * The result has no permission filter: the names of the tags are shared in
 * their scope, like in the autocomplete of the tag input, and the page of a
 * tag filters its pages itself.
 */
export const findWikiSearchTags = (
  { prisma }: Pick<ApplicationContext, "prisma">,
  { query, scope }: { readonly query: string; readonly scope: WikiScope },
): Promise<{ id: string; name: string }[]> =>
  prisma.wikiTag.findMany({
    where: {
      ...toWikiTagsWhere(scope),
      AND: query
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => ({
          name: {
            contains: escapeLikePattern(word),
            // Prisma compares a `citext` column as text
            mode: "insensitive" as const,
          },
        })),
    },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
    take: MAXIMUM_WIKI_SEARCH_TAGS,
  });

export interface FindWikiSearchPagesInput {
  readonly query: string;
  readonly match: SearchMatchKind;
  readonly scope: WikiScope;
  readonly limit: number;
}

export interface WikiSearchPage {
  readonly page: WikiSharedContextPage;
  readonly hit: SearchEngineHit;
}

/**
 * The pages of one scope that the actor can read, the best match first. The
 * query gets their ids and applies the limit to them, thus an actor with
 * narrow access still gets a full list.
 */
export const findWikiSearchPages = async (
  context: Pick<ApplicationContext, "searchEngine">,
  { query, match, scope, limit }: FindWikiSearchPagesInput,
): Promise<WikiSearchPage[]> => {
  const readablePages = new Map(
    [...scope.permissions].flatMap(([pageId, permissions]) => {
      const page = scope.pagesById.get(pageId);

      return page?.deletedAt === null && permissions.canRead
        ? [[pageId, page] as const]
        : [];
    }),
  );

  const hits = await findEngineHits(requireSearchEngine(context), match, {
    query,
    scope: {
      types: [],
      ids: [...readablePages.keys()],
      restrictedKeywordKinds: [],
    },
    limit,
  });

  return hits.flatMap((hit) => {
    const page = readablePages.get(hit.id);

    return page ? [{ page, hit }] : [];
  });
};
