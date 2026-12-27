import {
  SEARCH_MAXIMUM_RESULTS,
  SearchMatchKind,
  SearchPlace,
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
  type FindSearchHitsInput,
} from "./findSearchHits.js";
import { logSearchAttempt } from "./searchLog.js";

const PAGE_SIZE = DEFAULT_PAGE_LIMIT;

const FIRST_PAGE = 1;

/** The cursor comes from the URL, thus an unknown one gives the first page */
const pageSchema = z.coerce
  .number()
  .int()
  .min(FIRST_PAGE)
  .max(Math.ceil(SEARCH_MAXIMUM_RESULTS / PAGE_SIZE))
  .catch(FIRST_PAGE);

export interface FindSearchResultsInput extends Pick<
  FindSearchHitsInput,
  "query" | "types" | "age"
> {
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
  { query, cursor, ...input }: FindSearchResultsInput,
): Promise<SearchResults> =>
  withSpan(context, "findSearchResults", async () => {
    const page = pageSchema.parse(cursor);
    // The other pages belong to the same attempt
    if (page === FIRST_PAGE)
      logSearchAttempt(context, actor, {
        ...input,
        place: SearchPlace.ResultsPage,
        query,
      });

    const engine = requireSearchEngine(context);
    const { scope, keepVisibleHits } = await createSearchScope(
      context,
      actor,
      { ...input, match: SearchMatchKind.Exact },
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
