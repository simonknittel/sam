import {
  SEARCH_MAXIMUM_RESULTS,
  SearchMatchKind,
  type SearchContentType,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { DEFAULT_PAGE_LIMIT } from "../pagination.js";
import {
  addSpynetProfiles,
  type SpynetSearchHit,
} from "../spynet/findSpynetSearchHits.js";
import { withSpan } from "../withSpan.js";
import {
  addPictures,
  createSearchScope,
  requireSearchEngine,
} from "./findSearchHits.js";

const PAGE_SIZE = DEFAULT_PAGE_LIMIT;

const FIRST_PAGE = 1;

/** The cursor comes from the URL, thus an unknown one gives the first page */
const pageSchema = z.coerce
  .number()
  .int()
  .min(FIRST_PAGE)
  .max(Math.ceil(SEARCH_MAXIMUM_RESULTS / PAGE_SIZE))
  .catch(FIRST_PAGE);

export interface FindSearchResultsInput {
  readonly query: string;
  /** Without it, all types that a search of all apps finds */
  readonly types?: readonly SearchContentType[];
  readonly cursor?: string | null;
}

export interface SearchResults {
  readonly hits: SpynetSearchHit[];
  /** Of all pages, at most `SEARCH_MAXIMUM_RESULTS` */
  readonly totalCount: number;
  /** The number of hits on the pages before */
  readonly precedingCount: number;
  readonly nextCursor: string | null;
  readonly previousCursor: string | null;
}

/**
 * One page of all exact hits, for the results page of the web app. The best
 * match is first, thus no item gives a stable position: a cursor is the number
 * of its page.
 */
export const findSearchResults = (
  context: ApplicationContext,
  actor: Actor,
  { query, types, cursor }: FindSearchResultsInput,
): Promise<SearchResults> =>
  withSpan(context, "findSearchResults", async () => {
    const engine = requireSearchEngine(context);
    const page = pageSchema.parse(cursor);
    const { scope, keepVisibleHits } = await createSearchScope(
      context,
      actor,
      { match: SearchMatchKind.Exact, types },
      ({ canOpenPages }) => canOpenPages(actor),
    );

    const { hits, totalCount } = await engine.findExactPage({
      query,
      scope,
      page,
      pageSize: PAGE_SIZE,
    });
    const lastPage = Math.max(FIRST_PAGE, Math.ceil(totalCount / PAGE_SIZE));

    return {
      hits: await addSpynetProfiles(
        context,
        await addPictures(context, keepVisibleHits(hits)),
      ),
      totalCount,
      precedingCount: (page - FIRST_PAGE) * PAGE_SIZE,
      nextCursor: page < lastPage ? String(page + 1) : null,
      previousCursor:
        page > FIRST_PAGE ? String(Math.min(page - 1, lastPage)) : null,
    };
  });
