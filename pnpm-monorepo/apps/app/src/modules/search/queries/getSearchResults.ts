import { getApplicationContext, getRequestActor } from "@/modules/application";
import { log } from "@/modules/logging";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { withDuration } from "@/server/api/routers/search/withDuration";
import {
  findSearchResults,
  type FindSearchResultsInput,
} from "@sam-monorepo/application";

/**
 * Null when the search fails. The error boundary of the page would stay for
 * the next search term, because it resets only for a different page.
 */
export const getSearchResults = withTrace(
  "getSearchResults",
  async (input: FindSearchResultsInput) => {
    const actor = await getRequestActor();

    try {
      return await withDuration(() =>
        findSearchResults(getApplicationContext(), actor, input),
      );
    } catch (error) {
      log.error("Failed to load the results of the search", { error });
      return null;
    }
  },
);
