import { getApplicationContext, getRequestActor } from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { findOwnRecentWikiPageIds } from "@sam-monorepo/application";
import { cache } from "react";

/**
 * Newest first. Unfiltered: the callers apply the visibility. The visit of an
 * invisible page stays, in case the access returns.
 */
export const getWikiRecentVisitPageIds = cache(
  withTrace("getWikiRecentVisitPageIds", async (): Promise<string[]> =>
    findOwnRecentWikiPageIds(getApplicationContext(), await getRequestActor()),
  ),
);
