import { EmptyState } from "@/modules/common/components/EmptyState";
import { Tile } from "@/modules/common/components/Tile";
import {
  SEARCH_QUERY_MAXIMUM_LENGTH,
  SEARCH_QUERY_MINIMUM_LENGTH,
} from "@sam-monorepo/domain";
import type { SearchParams } from "nuqs/server";
import { getSearchResults } from "../queries/getSearchResults";
import { searchResultFilters } from "../utils/searchResultFilters";
import { SearchResultList } from "./SearchResultList";

interface Props {
  readonly searchParams: Promise<SearchParams>;
}

export const SearchResults = async ({ searchParams }: Props) => {
  // The direction is not necessary: a cursor is the number of a page
  const {
    q,
    type: types,
    age,
    cursor,
  } = await searchResultFilters.load(searchParams);
  const query = (q ?? "").trim().slice(0, SEARCH_QUERY_MAXIMUM_LENGTH);

  if (query.length < SEARCH_QUERY_MINIMUM_LENGTH)
    return (
      <Tile>
        <EmptyState>
          Gib einen Suchbegriff mit mindestens {SEARCH_QUERY_MINIMUM_LENGTH}{" "}
          Zeichen ein.
        </EmptyState>
      </Tile>
    );

  const results = await getSearchResults({
    query,
    types: types.length > 0 ? types : undefined,
    age,
    cursor,
  });
  if (!results)
    return (
      <Tile>
        <EmptyState>Die Suche ist fehlgeschlagen.</EmptyState>
      </Tile>
    );

  return (
    <SearchResultList query={query} types={types} age={age} results={results} />
  );
};
