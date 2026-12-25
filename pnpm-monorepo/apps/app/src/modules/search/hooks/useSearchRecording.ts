import { api } from "@/trpc/react";
import {
  SearchMatchKind,
  type SearchContentType,
  type SearchPlace,
} from "@sam-monorepo/domain";
import { useRef } from "react";
import { SearchStatus, type SearchState } from "../utils/getSearchState";

interface OpenedHit {
  readonly id: string;
  readonly type: SearchContentType;
  readonly title: string;
  readonly path: string;
}

/** Null for a hit that is not in the list anymore */
const locateHit = (
  { exactHits, meaningHits }: SearchState<{ readonly id: string }>,
  { id, type, title, path }: OpenedHit,
) => {
  const index = [...exactHits, ...meaningHits].findIndex(
    (hit) => hit.id === id,
  );
  if (index === -1) return null;

  return {
    type,
    title,
    path,
    match:
      index < exactHits.length
        ? SearchMatchKind.Exact
        : SearchMatchKind.Meaning,
    position: index + 1,
  };
};

/**
 * Records a search one time, when the user opens a hit or closes the search:
 * for the system log and for the search analytics. A search whose hits did not
 * arrive before is not recorded.
 */
export const useSearchRecording = (
  place: Exclude<SearchPlace, SearchPlace.Mcp>,
  search: SearchState<{ readonly id: string }>,
) => {
  const { mutate } = api.search.recordFinished.useMutation();
  const recordedQueryRef = useRef<string | null>(null);

  const record = (openedHit: OpenedHit | null) => {
    if (search.status !== SearchStatus.Success) return;

    recordedQueryRef.current = search.query;
    mutate({
      place,
      query: search.query,
      exactHitCount: search.exactHits.length,
      meaningHitCount: search.isComplete ? search.meaningHits.length : null,
      durationMilliseconds: search.durationMilliseconds ?? 0,
      openedHit: openedHit && locateHit(search, openedHit),
    });
  };

  return {
    recordOpenedHit: record,
    recordClosedSearch: () => {
      // The search also closes after the user opened a hit
      if (recordedQueryRef.current !== search.query) record(null);
    },
  };
};
