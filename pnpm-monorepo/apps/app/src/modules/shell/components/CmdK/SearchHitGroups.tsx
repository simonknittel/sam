import { AllResultsLabel } from "@/modules/search/components/AllResultsLabel";
import {
  SearchStatus,
  type SearchState,
} from "@/modules/search/utils/getSearchState";
import { getSearchResultsHref } from "@/modules/search/utils/searchResultFilters";
import type { LinkedSearchHit } from "@sam-monorepo/application";
import {
  SEARCH_QUERY_MINIMUM_LENGTH,
  SearchContentAge,
  type SearchContentType,
} from "@sam-monorepo/domain";
import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

interface Props<Hit extends LinkedSearchHit> {
  readonly search: SearchState<Hit>;
  readonly heading: ReactNode;
  readonly renderHit: (hit: Hit) => ReactNode;
  readonly onSelect: (hit: Hit) => void;
  /** The types of the results page. Empty: all types. */
  readonly resultTypes: readonly SearchContentType[];
  readonly onShowAllResults: () => void;
  /** False when other entries match, thus the list is not empty */
  readonly showsEmptyMessage: boolean;
  /**
   * Whether the types can have outdated items: without a hit, a link then
   * leads to them
   */
  readonly hasOutdatedItems?: boolean;
}

export const SearchHitGroups = <Hit extends LinkedSearchHit>({
  search: { status, query, exactHits, meaningHits, isComplete },
  heading,
  renderHit,
  onSelect,
  resultTypes,
  onShowAllResults,
  showsEmptyMessage,
  hasOutdatedItems = false,
}: Props<Hit>) => {
  const router = useRouter();

  const showResultsPage = (age: SearchContentAge) => () => {
    router.push(getSearchResultsHref(query, resultTypes, age));
    onShowAllResults();
  };

  switch (status) {
    case SearchStatus.Idle:
      return showsEmptyMessage ? (
        <Command.Group heading={heading}>
          <Command.Item disabled>
            Mindestens {SEARCH_QUERY_MINIMUM_LENGTH} Zeichen eingeben
          </Command.Item>
        </Command.Group>
      ) : null;

    case SearchStatus.Loading:
      return (
        <Command.Group heading={heading}>
          <LoadingHits />
        </Command.Group>
      );

    case SearchStatus.Error:
      return (
        <Command.Group heading={heading}>
          <Command.Item disabled>Die Suche ist fehlgeschlagen.</Command.Item>
        </Command.Group>
      );

    case SearchStatus.Success:
      if (exactHits.length + meaningHits.length === 0) {
        if (!isComplete)
          return (
            <Command.Group heading={heading}>
              <LoadingHits />
            </Command.Group>
          );

        return (
          <>
            {showsEmptyMessage && (
              <Command.Group heading={heading}>
                <Command.Item disabled>Keine Ergebnisse</Command.Item>
              </Command.Group>
            )}

            {hasOutdatedItems && (
              <Command.Item
                value="outdated-results"
                className="cmdk-all-results"
                onSelect={showResultsPage(SearchContentAge.Outdated)}
              >
                <AllResultsLabel>
                  Vergangenes und Abgeschlossenes durchsuchen
                </AllResultsLabel>
              </Command.Item>
            )}
          </>
        );
      }

      return (
        <>
          {exactHits.length > 0 && (
            <Command.Group heading={heading}>
              <Hits
                hits={exactHits}
                renderHit={renderHit}
                onSelect={onSelect}
              />
            </Command.Group>
          )}

          {meaningHits.length > 0 && (
            <Command.Group heading="Thematisch passend">
              <Hits
                hits={meaningHits}
                renderHit={renderHit}
                onSelect={onSelect}
              />
            </Command.Group>
          )}

          {/* Not before the hits: cmdk selects the first entry that it gets */}
          <Command.Item
            value="all-results"
            className="cmdk-all-results"
            onSelect={showResultsPage(SearchContentAge.Current)}
          >
            <AllResultsLabel />
          </Command.Item>
        </>
      );

    default:
      throw new Error(`Unknown status: ${status satisfies never}`);
  }
};

const LoadingHits = () => {
  return (
    <div
      role="status"
      className="mx-2 h-24 animate-pulse rounded-secondary bg-neutral-800 motion-reduce:animate-none"
    >
      <span className="sr-only">Suche läuft …</span>
    </div>
  );
};

interface HitsProps<Hit extends LinkedSearchHit> {
  readonly hits: readonly Hit[];
  readonly renderHit: (hit: Hit) => ReactNode;
  readonly onSelect: (hit: Hit) => void;
}

const Hits = <Hit extends LinkedSearchHit>({
  hits,
  renderHit,
  onSelect,
}: HitsProps<Hit>) => {
  const router = useRouter();

  return hits.map((hit) => (
    <Command.Item
      key={hit.id}
      // The id keeps the value unique: two hits can show the same text
      value={hit.id}
      onSelect={() => {
        router.push(hit.path);
        onSelect(hit);
      }}
    >
      {renderHit(hit)}
    </Command.Item>
  ));
};
