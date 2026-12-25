import { AppId, SearchContentType } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  findLinkedSearchHits,
  type FindSearchHitsInput,
  type LinkedSearchHit,
} from "../search/findSearchHits.js";
import { getSearchContentTypesOfApp } from "../search/searchContentDefinitions.js";
import { withSpan } from "../withSpan.js";
import {
  loadSpynetSearchProfiles,
  type SpynetSearchProfile,
} from "./spynetSearchProfiles.js";

export interface SpynetSearchHit extends LinkedSearchHit {
  /** Null for the other types of the Spynet, for example the notes */
  readonly profile: SpynetSearchProfile | null;
}

const PROFILE_TYPES: ReadonlySet<SearchContentType> = new Set([
  SearchContentType.Citizen,
  SearchContentType.Organization,
]);

/** The search in everything that the search index has from the Spynet */
export const findSpynetSearchHits = (
  context: ApplicationContext,
  actor: Actor,
  { types, ...input }: FindSearchHitsInput,
): Promise<SpynetSearchHit[]> =>
  withSpan(context, "findSpynetSearchHits", async () => {
    const hits = await findLinkedSearchHits(context, actor, {
      ...input,
      types: getSearchContentTypesOfApp(AppId.Spynet).filter(
        (type) => types === undefined || types.includes(type),
      ),
    });
    const profiles = await loadSpynetSearchProfiles(context, hits);

    return hits.flatMap((hit) => {
      const profile = profiles.get(hit.id) ?? null;

      // The citizen or the organization was deleted during the search
      return !profile && PROFILE_TYPES.has(hit.type)
        ? []
        : [{ ...hit, profile }];
    });
  });
