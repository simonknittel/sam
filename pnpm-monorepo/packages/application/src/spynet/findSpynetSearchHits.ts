import {
  AppId,
  SearchContentType,
  SearchMatchKind,
  SearchPlace,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  findHitsWithPictures,
  type FindSearchHitsInput,
  type LinkedSearchHit,
} from "../search/findSearchHits.js";
import { getSearchContentTypesOfApp } from "../search/searchContentDefinitions.js";
import { logSearchAttempt } from "../search/searchLog.js";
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

/** The hits with the profiles of the citizens and of the organizations */
export const addSpynetProfiles = async (
  context: ApplicationContext,
  hits: readonly LinkedSearchHit[],
): Promise<SpynetSearchHit[]> => {
  const profiles = await loadSpynetSearchProfiles(context, hits);

  return hits.flatMap((hit) => {
    const profile = profiles.get(hit.id) ?? null;

    // The citizen or the organization was deleted during the search
    return !profile && PROFILE_TYPES.has(hit.type) ? [] : [{ ...hit, profile }];
  });
};

/** The search in everything that the search index has from the Spynet */
export const findSpynetSearchHits = (
  context: ApplicationContext,
  actor: Actor,
  input: FindSearchHitsInput,
): Promise<SpynetSearchHit[]> =>
  withSpan(context, "findSpynetSearchHits", async () => {
    if (input.match === SearchMatchKind.Exact)
      logSearchAttempt(context, actor, {
        ...input,
        place: SearchPlace.Spynet,
      });

    const hits = await findHitsWithPictures(context, actor, {
      ...input,
      types: getSearchContentTypesOfApp(AppId.Spynet).filter(
        (type) => input.types === undefined || input.types.includes(type),
      ),
    });

    return addSpynetProfiles(context, hits);
  });
