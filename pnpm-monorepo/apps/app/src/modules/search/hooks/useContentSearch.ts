import { api } from "@/trpc/react";
import { SearchMatchKind } from "@sam-monorepo/domain";
import { getSearchState } from "../utils/getSearchState";
import { getSearchQueryOptions, useSearchTerms } from "./useSearchTerms";

/** The search in the content of all apps */
export const useContentSearch = (input: string) => {
  const terms = useSearchTerms(input);

  const exact = api.search.find.useQuery(
    { query: terms.exact, match: SearchMatchKind.Exact },
    getSearchQueryOptions(terms.exact),
  );
  const meaning = api.search.find.useQuery(
    { query: terms.meaning, match: SearchMatchKind.Meaning },
    getSearchQueryOptions(terms.meaning),
  );

  return getSearchState(terms, exact, meaning);
};
