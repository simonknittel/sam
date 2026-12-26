import {
  SEARCH_QUERY_MINIMUM_LENGTH,
  type SearchContentType,
} from "@sam-monorepo/domain";

export enum SearchStatus {
  Idle = "idle",
  Loading = "loading",
  Error = "error",
  Success = "success",
}

/** The text of the search field, and the two delayed copies that are searched */
export interface SearchTerms {
  /** The filter of the user. Empty: all types. */
  readonly types: readonly SearchContentType[];
  readonly current: string;
  readonly exact: string;
  readonly meaning: string;
}

interface SearchRequest<Hit> {
  readonly data:
    | {
        readonly hits: readonly Hit[];
        readonly durationMilliseconds: number;
      }
    | undefined;
  readonly isError: boolean;
}

export interface SearchState<Hit> {
  readonly status: SearchStatus;
  readonly query: string;
  readonly types: readonly SearchContentType[];
  readonly exactHits: readonly Hit[];
  /** Without the items that are already exact hits */
  readonly meaningHits: readonly Hit[];
  /** False while hits by meaning can still arrive */
  readonly isComplete: boolean;
  /** The duration of the exact search. Null without hits of this search. */
  readonly durationMilliseconds: number | null;
}

const withoutHits = (
  status: SearchStatus,
  { current, types }: SearchTerms,
) => ({
  status,
  query: current,
  types,
  exactHits: [],
  meaningHits: [],
  isComplete: status !== SearchStatus.Loading,
  durationMilliseconds: null,
});

/**
 * The hits always belong to the current text, thus Enter cannot open a hit of
 * an earlier text. The hits by meaning appear only after the exact hits, thus
 * they never move an exact hit. An error of the search by meaning is not
 * shown, because the exact hits are still correct.
 */
export const getSearchState = <Hit extends { readonly id: string }>(
  terms: SearchTerms,
  exact: SearchRequest<Hit>,
  meaning: SearchRequest<Hit>,
): SearchState<Hit> => {
  if (terms.current.length < SEARCH_QUERY_MINIMUM_LENGTH)
    return withoutHits(SearchStatus.Idle, terms);
  if (terms.exact !== terms.current)
    return withoutHits(SearchStatus.Loading, terms);
  if (exact.isError) return withoutHits(SearchStatus.Error, terms);
  if (!exact.data) return withoutHits(SearchStatus.Loading, terms);

  const exactIds = new Set(exact.data.hits.map(({ id }) => id));
  const isMeaningCurrent = terms.meaning === terms.current;

  return {
    status: SearchStatus.Success,
    query: terms.current,
    types: terms.types,
    exactHits: exact.data.hits,
    meaningHits: isMeaningCurrent
      ? (meaning.data?.hits ?? []).filter(({ id }) => !exactIds.has(id))
      : [],
    isComplete:
      isMeaningCurrent && (meaning.data !== undefined || meaning.isError),
    durationMilliseconds: exact.data.durationMilliseconds,
  };
};
