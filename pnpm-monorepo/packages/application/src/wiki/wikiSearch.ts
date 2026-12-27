import { SearchMatchKind, SearchPlace } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { logSearchAttempt } from "../search/searchLog.js";
import { withSpan } from "../withSpan.js";
import { buildVisibleWikiBreadcrumb } from "./wikiBreadcrumb.js";
import { findReadableWikiScope, type WikiScopeTarget } from "./wikiScope.js";
import { findWikiSearchPages, findWikiSearchTags } from "./wikiSearchQuery.js";

const MAXIMUM_WIKI_SEARCH_PAGES = 20;

export interface WikiSearchPageResult {
  readonly id: string;
  readonly title: string;
  /** With `SEARCH_MARK_START` and `SEARCH_MARK_END` around the matches */
  readonly markedTitle: string;
  readonly slug: string;
  readonly iconId: string | null;
  readonly breadcrumb: string[];
  /** The text around the first match, with marks. Null without a match in it */
  readonly preview: string | null;
  readonly matchedTags: readonly string[];
}

export interface WikiSearchTagResult {
  readonly id: string;
  readonly name: string;
}

export interface WikiSearchResults {
  readonly tags: WikiSearchTagResult[];
  readonly pages: WikiSearchPageResult[];
}

export interface FindWikiSearchResultsInput {
  readonly query: string;
  readonly match: SearchMatchKind;
  readonly target: WikiScopeTarget;
}

const EMPTY_RESULTS: WikiSearchResults = { tags: [], pages: [] };

export const findWikiSearchResults = (
  context: ApplicationContext,
  actor: Actor,
  { query, match, target }: FindWikiSearchResultsInput,
): Promise<WikiSearchResults> =>
  withSpan(context, "findWikiSearchResults", async () => {
    if (match === SearchMatchKind.Exact)
      logSearchAttempt(context, actor, { place: SearchPlace.Wiki, query });

    /**
     * The gate of the briefing: without it, the page results are empty (the
     * gate of the parent), but the tag results give the names of the tags
     * to holders of `event;read` that the layout refuses
     */
    const scope = await findReadableWikiScope(context, actor, target);
    if (!scope) return EMPTY_RESULTS;

    const [tags, pages] = await Promise.all([
      match === SearchMatchKind.Exact
        ? findWikiSearchTags(context, { query, scope })
        : [],
      findWikiSearchPages(context, {
        query,
        match,
        scope,
        limit: MAXIMUM_WIKI_SEARCH_PAGES,
      }),
    ]);

    return {
      tags,
      pages: pages.map(({ page, hit }) => ({
        id: page.id,
        title: page.title,
        markedTitle: hit.markedTitle,
        slug: page.slug,
        iconId: page.iconId,
        breadcrumb: buildVisibleWikiBreadcrumb(scope, page),
        preview: hit.preview,
        matchedTags: hit.matchedTags,
      })),
    };
  });
