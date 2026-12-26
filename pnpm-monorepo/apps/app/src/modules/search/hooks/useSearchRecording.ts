import { api } from "@/trpc/react";
import {
  SearchMatchKind,
  type SearchContentAge,
  type SearchContentType,
  type SearchPlace,
} from "@sam-monorepo/domain";
import { useEffect, useEffectEvent, useRef, type RefObject } from "react";
import { SearchStatus, type SearchState } from "../utils/getSearchState";

interface OpenedHit {
  readonly id: string;
  readonly type: SearchContentType;
  readonly title: string;
  readonly path: string;
}

interface RecordedSearch extends SearchState<{ readonly id: string }> {
  /** For a search whose exact hits have pages: the hits are one page */
  readonly page?: {
    readonly totalCount: number;
    readonly precedingCount: number;
    readonly age: SearchContentAge;
  };
}

/** False when the user replaces the text, true while the user completes it */
const isSameSearch = (firstQuery: string, secondQuery: string) =>
  secondQuery !== "" &&
  (firstQuery.startsWith(secondQuery) || secondQuery.startsWith(firstQuery));

const locateHit = (
  { exactHits, meaningHits, page }: RecordedSearch,
  { id, type, title, path }: OpenedHit,
) => ({
  type,
  title,
  path,
  match: exactHits.some((hit) => hit.id === id)
    ? SearchMatchKind.Exact
    : SearchMatchKind.Meaning,
  position:
    (page?.precedingCount ?? 0) +
    [...exactHits, ...meaningHits].findIndex((hit) => hit.id === id) +
    1,
});

/**
 * Records a search one time, for the system log and for the search analytics:
 * when the user opens a hit, closes the search or replaces its text. A search
 * whose hits did not arrive before is not recorded.
 *
 * @param endedQueryRef The text of the last ended search: the same text is a
 * new search only after a change. The ref must live as long as the text of the
 * search field.
 */
export const useSearchRecording = (
  place: Exclude<SearchPlace, SearchPlace.Mcp>,
  search: RecordedSearch,
  endedQueryRef: RefObject<string | null>,
) => {
  const { mutate } = api.search.recordFinished.useMutation();
  /** The last search with hits, until it ends */
  const openSearchRef = useRef<RecordedSearch | null>(null);

  const endSearch = () => {
    const endedSearch = openSearchRef.current;
    openSearchRef.current = null;
    if (endedSearch) endedQueryRef.current = endedSearch.query;

    return endedSearch;
  };

  const record = (openedHit: OpenedHit | null) => {
    const endedSearch = endSearch();
    if (!endedSearch) return;

    mutate({
      place,
      query: endedSearch.query,
      types: [...endedSearch.types],
      age: endedSearch.page?.age,
      exactHitCount:
        endedSearch.page?.totalCount ?? endedSearch.exactHits.length,
      meaningHitCount: endedSearch.isComplete
        ? endedSearch.meaningHits.length
        : null,
      durationMilliseconds: endedSearch.durationMilliseconds ?? 0,
      openedHit: openedHit && locateHit(endedSearch, openedHit),
    });
  };

  const followSearch = useEffectEvent((currentSearch: RecordedSearch) => {
    if (
      openSearchRef.current &&
      !isSameSearch(openSearchRef.current.query, currentSearch.query)
    )
      record(null);
    if (currentSearch.query !== endedQueryRef.current)
      endedQueryRef.current = null;
    if (
      currentSearch.status === SearchStatus.Success &&
      endedQueryRef.current === null
    )
      openSearchRef.current = currentSearch;
  });
  useEffect(() => followSearch(search), [search]);

  const handleUnmount = useEffectEvent(() => record(null));
  useEffect(() => () => handleUnmount(), []);

  return {
    recordOpenedHit: record,
    recordClosedSearch: () => record(null),
    /** The user found something that is not a hit, for example a menu entry */
    discardSearch: () => {
      endSearch();
    },
  };
};
