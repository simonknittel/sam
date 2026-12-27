import { SearchMatchKind, SearchPlace } from "@sam-monorepo/domain";
import { buildWikiPageHref } from "@sam-monorepo/wiki-editor/helpers";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { idSchema, pageLimitSchema } from "../pagination.js";
import { searchQuerySchema } from "../search/findSearchHits.js";
import { logFinishedSearch, logSearchAttempt } from "../search/searchLog.js";
import { toMarkdownMarks } from "../search/searchMarks.js";
import { withSpan } from "../withSpan.js";
import { loadReadableWikiScope } from "./readableWikiScope.js";
import { findWikiSearchPages, findWikiSearchTags } from "./wikiSearchQuery.js";

export const searchWikiInputSchema = z.object({
  query: searchQuerySchema,
  event_id: idSchema
    .optional()
    .describe("The briefing of this event instead of the global wiki."),
  limit: pageLimitSchema,
});

export type SearchWikiInput = z.output<typeof searchWikiInputSchema>;

export interface SearchWikiOutput {
  /** The best match first */
  readonly pages: {
    readonly id: string;
    readonly title: string;
    readonly path: string;
    /**
     * Plain text around the first match, with the matches in `**`. The title
     * when the text does not match.
     */
    readonly snippet: string;
    readonly matched_tags: string[];
  }[];
  readonly tags: { readonly id: string; readonly name: string }[];
}

export const searchWiki = (
  context: ApplicationContext,
  actor: Actor,
  input: SearchWikiInput,
): Promise<SearchWikiOutput> =>
  withSpan(context, "searchWiki", async () => {
    const startedAt = performance.now();
    const { query, limit } = input;
    const attempt = { place: SearchPlace.Mcp, query };
    logSearchAttempt(context, actor, attempt);

    const scope = await loadReadableWikiScope(context, actor, input.event_id);
    const [tags, pages] = await Promise.all([
      findWikiSearchTags(context, { query, scope }),
      findWikiSearchPages(context, {
        query,
        match: SearchMatchKind.Exact,
        scope,
        limit,
      }),
    ]);

    logFinishedSearch(context, actor, {
      ...attempt,
      exactHitCount: pages.length,
      meaningHitCount: null,
      durationMilliseconds: performance.now() - startedAt,
      openedHit: null,
    });

    return {
      pages: pages.map(({ page, hit }) => ({
        id: page.id,
        title: page.title,
        path: buildWikiPageHref(scope.hrefBase, page),
        snippet: toMarkdownMarks(hit.preview ?? hit.markedTitle),
        matched_tags: [...hit.matchedTags],
      })),
      tags,
    };
  });
