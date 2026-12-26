"use client";

import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { EmptyState } from "@/modules/common/components/EmptyState";
import { ResetFiltersLink } from "@/modules/common/components/ResetFiltersLink";
import { Tile } from "@/modules/common/components/Tile";
import { CursorPaginationControls } from "@/modules/common/CursorPagination/CursorPaginationControls";
import { api } from "@/trpc/react";
import type {
  LinkedSearchHit,
  SearchResults,
  SpynetSearchHit,
} from "@sam-monorepo/application";
import {
  SEARCH_MAXIMUM_RESULTS,
  SearchMatchKind,
  SearchPlace,
  type SearchContentAge,
  type SearchContentType,
} from "@sam-monorepo/domain";
import { useSearchRecording } from "../hooks/useSearchRecording";
import { getSearchQueryOptions } from "../hooks/useSearchTerms";
import { getSearchState } from "../utils/getSearchState";
import { SearchResultItem } from "./SearchResultItem";

/**
 * Not in the component: the back button of the browser shows the same search
 * again, and this is not a second search
 */
const endedQueryRef: { current: string | null } = { current: null };

const formatResultCount = (count: number) => {
  if (count === 1) return "1 Ergebnis";

  const countText = count.toLocaleString("de-DE");
  return count < SEARCH_MAXIMUM_RESULTS
    ? `${countText} Ergebnisse`
    : `Mindestens ${countText} Ergebnisse`;
};

interface Props {
  readonly query: string;
  /** Empty: all types */
  readonly types: readonly SearchContentType[];
  readonly age: SearchContentAge;
  readonly results: SearchResults & { readonly durationMilliseconds: number };
}

export const SearchResultList = ({ query, types, age, results }: Props) => {
  const { totalCount, precedingCount, nextCursor, previousCursor } = results;
  const isFirstPage = precedingCount === 0;

  /** Not with the exact hits, because the language model is slower */
  const meaning = api.search.find.useQuery(
    {
      query,
      match: SearchMatchKind.Meaning,
      types: [...types],
      age,
    },
    { ...getSearchQueryOptions(query), enabled: isFirstPage },
  );
  const search = getSearchState<LinkedSearchHit | SpynetSearchHit>(
    { types, current: query, exact: query, meaning: query },
    { data: results, isError: false },
    meaning,
  );
  const { recordOpenedHit } = useSearchRecording(
    SearchPlace.ResultsPage,
    { ...search, page: { totalCount, precedingCount, age } },
    endedQueryRef,
  );

  const { exactHits, isComplete } = search;
  const meaningHits = isFirstPage ? search.meaningHits : [];

  return (
    <div className="flex flex-col gap-4">
      {(exactHits.length > 0 || meaningHits.length === 0) && (
        <Tile
          heading={totalCount > 0 ? formatResultCount(totalCount) : undefined}
          childrenClassName="flex flex-col gap-4"
        >
          {exactHits.length > 0 ? (
            <ResultItems hits={exactHits} onOpen={recordOpenedHit} />
          ) : (
            <EmptyResults
              isLoading={isFirstPage && !isComplete}
              hasTypeFilter={types.length > 0}
            />
          )}

          <CursorPaginationControls
            nextCursor={nextCursor}
            prevCursor={previousCursor}
          />
        </Tile>
      )}

      {meaningHits.length > 0 && (
        <Tile heading="Thematisch passend">
          <ResultItems hits={meaningHits} onOpen={recordOpenedHit} />
        </Tile>
      )}
    </div>
  );
};

interface EmptyResultsProps {
  /** Hits by meaning can still arrive */
  readonly isLoading: boolean;
  readonly hasTypeFilter: boolean;
}

const EmptyResults = ({ isLoading, hasTypeFilter }: EmptyResultsProps) => {
  if (isLoading)
    return (
      <p role="status" className="flex items-center gap-2 text-neutral-400">
        <AsciiSpinner />
        Suche läuft …
      </p>
    );

  return (
    <EmptyState>
      Keine Ergebnisse.{" "}
      {hasTypeFilter && (
        // The search term stays
        <ResetFiltersLink names={["type", "cursor", "direction"]} />
      )}
    </EmptyState>
  );
};

interface ResultItemsProps {
  readonly hits: readonly (LinkedSearchHit | SpynetSearchHit)[];
  readonly onOpen: (hit: LinkedSearchHit) => void;
}

const ResultItems = ({ hits, onOpen }: ResultItemsProps) => (
  <ul className="-mx-4 -mt-4 divide-y divide-white/5 last:-mb-4">
    {hits.map((hit) => (
      <SearchResultItem key={hit.id} hit={hit} onOpen={onOpen} />
    ))}
  </ul>
);
