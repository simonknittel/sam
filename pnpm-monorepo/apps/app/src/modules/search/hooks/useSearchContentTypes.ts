import { api } from "@/trpc/react";
import type { AppId } from "@sam-monorepo/domain";

const STALE_AFTER_MILLISECONDS = 60_000;

/**
 * The types for `SearchTypeFilter`. The request costs as much as a search,
 * thus it waits until the user opens the search.
 *
 * @param appId Only the types of this app
 */
export const useSearchContentTypes = (isOpen: boolean, appId?: AppId) => {
  const { data = [] } = api.search.listTypes.useQuery(undefined, {
    enabled: isOpen,
    staleTime: STALE_AFTER_MILLISECONDS,
  });

  return data
    .filter((available) => appId === undefined || available.appId === appId)
    .map(({ type }) => type);
};
