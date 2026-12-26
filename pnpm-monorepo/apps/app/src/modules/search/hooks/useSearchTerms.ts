import {
  SEARCH_QUERY_MAXIMUM_LENGTH,
  SEARCH_QUERY_MINIMUM_LENGTH,
  type SearchContentType,
} from "@sam-monorepo/domain";
import { useDebounce } from "@uidotdev/usehooks";
import type { SearchTerms } from "../utils/getSearchState";

const EXACT_DELAY_MILLISECONDS = 200;

/** The search by meaning costs more, thus it waits for the end of the typing */
const MEANING_DELAY_MILLISECONDS = 600;

export const useSearchTerms = (
  input: string,
  types: readonly SearchContentType[],
): SearchTerms => {
  // The procedures refuse a longer text, thus only its start is sent
  const current = input.trim().slice(0, SEARCH_QUERY_MAXIMUM_LENGTH);

  return {
    types,
    current,
    exact: useDebounce(current, EXACT_DELAY_MILLISECONDS),
    meaning: useDebounce(current, MEANING_DELAY_MILLISECONDS),
  };
};

export const getSearchQueryOptions = (term: string) => ({
  enabled: term.length >= SEARCH_QUERY_MINIMUM_LENGTH,
  // The next keystroke sends a new request, thus a retry only delays the error
  retry: false,
});
