import { api } from "@/trpc/react";
import { SearchMatchKind, type SearchContentType } from "@sam-monorepo/domain";
import { getSearchState } from "../utils/getSearchState";
import { getSearchQueryOptions, useSearchTerms } from "./useSearchTerms";

/** The search in the content of all apps */
export const useContentSearch = (
  input: string,
  type: SearchContentType | null,
) => {
  const types = type ? [type] : [];
  const terms = useSearchTerms(input, types);

  const exact = api.search.find.useQuery(
    { query: terms.exact, match: SearchMatchKind.Exact, types },
    getSearchQueryOptions(terms.exact),
  );
  const meaning = api.search.find.useQuery(
    { query: terms.meaning, match: SearchMatchKind.Meaning, types },
    getSearchQueryOptions(terms.meaning),
  );

  return getSearchState(terms, exact, meaning);
};
