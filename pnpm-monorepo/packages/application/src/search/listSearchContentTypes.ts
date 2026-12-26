import type { AppId, SearchContentType } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import { loadVisibleIds } from "./findSearchHits.js";
import type { VisibleContentFilter } from "./searchContentDefinition.js";
import { SEARCH_CONTENT_DEFINITIONS } from "./searchContentDefinitions.js";

export interface AvailableSearchContentType {
  readonly type: SearchContentType;
  readonly appId: AppId;
}

/**
 * The types for the filter of the web app: only those in which
 * `findLinkedSearchHits()` can find at least one item for the actor, with the
 * same filter
 */
export const listSearchContentTypes = (
  context: ApplicationContext,
  actor: Actor,
  filter: VisibleContentFilter,
): Promise<AvailableSearchContentType[]> =>
  withSpan(context, "listSearchContentTypes", async () => {
    const definitions = SEARCH_CONTENT_DEFINITIONS.filter(
      (definition) =>
        definition.loadVisibleIds !== null && definition.canOpenPages(actor),
    );
    const visibleIds = await loadVisibleIds(
      context,
      actor,
      definitions,
      filter,
    );

    return definitions
      .filter((definition) => (visibleIds.get(definition)?.size ?? 0) > 0)
      .map(({ type, appId }) => ({ type, appId }));
  });
