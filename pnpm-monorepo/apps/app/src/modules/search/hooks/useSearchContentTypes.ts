import { api } from "@/trpc/react";
import type { AppId, SearchContentAge } from "@sam-monorepo/domain";

const STALE_AFTER_MILLISECONDS = 60_000;

interface Options {
  readonly isOpen: boolean;
  /** Only the types with items of this age */
  readonly age?: SearchContentAge;
  /** Only the types of this app */
  readonly appId?: AppId;
}

/**
 * The types for `SearchTypeFilter`. The request costs as much as a search,
 * thus it waits until the user opens the search.
 */
export const useSearchContentTypes = ({ isOpen, age, appId }: Options) => {
  const { data = [] } = api.search.listTypes.useQuery(
    { age },
    { enabled: isOpen, staleTime: STALE_AFTER_MILLISECONDS },
  );

  return data
    .filter((available) => appId === undefined || available.appId === appId)
    .map(({ type }) => type);
};
