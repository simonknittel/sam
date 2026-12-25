import {
  getSearchQueryOptions,
  useSearchTerms,
} from "@/modules/search/hooks/useSearchTerms";
import { getSearchState } from "@/modules/search/utils/getSearchState";
import { api } from "@/trpc/react";
import { SearchMatchKind } from "@sam-monorepo/domain";

/** The search in everything that belongs to the Spynet */
export const useSpynetSearch = (input: string) => {
  const terms = useSearchTerms(input);

  const exact = api.spynet.search.useQuery(
    { query: terms.exact, match: SearchMatchKind.Exact },
    getSearchQueryOptions(terms.exact),
  );
  const meaning = api.spynet.search.useQuery(
    { query: terms.meaning, match: SearchMatchKind.Meaning },
    getSearchQueryOptions(terms.meaning),
  );

  return getSearchState(terms, exact, meaning);
};
