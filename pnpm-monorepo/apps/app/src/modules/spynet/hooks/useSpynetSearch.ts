import {
  getSearchQueryOptions,
  useSearchTerms,
} from "@/modules/search/hooks/useSearchTerms";
import { getSearchState } from "@/modules/search/utils/getSearchState";
import { api } from "@/trpc/react";
import { SearchMatchKind, type SearchContentType } from "@sam-monorepo/domain";

/** The search in everything that belongs to the Spynet */
export const useSpynetSearch = (
  input: string,
  type: SearchContentType | null,
) => {
  const types = type ? [type] : [];
  const terms = useSearchTerms(input, types);

  const exact = api.spynet.search.useQuery(
    { query: terms.exact, match: SearchMatchKind.Exact, types },
    getSearchQueryOptions(terms.exact),
  );
  const meaning = api.spynet.search.useQuery(
    { query: terms.meaning, match: SearchMatchKind.Meaning, types },
    getSearchQueryOptions(terms.meaning),
  );

  return getSearchState(terms, exact, meaning);
};
