"use client";

import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import {
  ALL_RESULTS_ITEM,
  AllResultsAutocompleteItem,
} from "@/modules/search/components/AllResultsAutocompleteItem";
import { SearchTypeFilter } from "@/modules/search/components/SearchTypeFilter";
import { useSearchContentTypes } from "@/modules/search/hooks/useSearchContentTypes";
import { useSearchRecording } from "@/modules/search/hooks/useSearchRecording";
import {
  SearchStatus,
  type SearchState,
} from "@/modules/search/utils/getSearchState";
import { useSpynetSearch } from "@/modules/spynet/hooks/useSpynetSearch";
import { Autocomplete } from "@base-ui/react/autocomplete";
import type { SpynetSearchHit } from "@sam-monorepo/application";
import {
  AppId,
  SearchPlace,
  type SearchContentType,
} from "@sam-monorepo/domain";
import {
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { FaSearch, FaTimes } from "react-icons/fa";
import { SpynetSearchAutocompleteHit } from "./SpynetSearchAutocompleteHit";

export const SpynetSearchAutocomplete = () => {
  const [query, setQuery] = useState("");
  const [type, setType] = useState<SearchContentType | null>(null);
  const [isOpenRequested, setIsOpenRequested] = useState(false);
  const search = useSpynetSearch(query, type);
  const types = useSearchContentTypes(isOpenRequested, AppId.Spynet);
  const inputRef = useRef<HTMLInputElement>(null);
  const filterRef = useRef<HTMLDivElement>(null);
  /** True after the Tab key went from the chips to the hits */
  const isInHitsRef = useRef(false);
  const endedQueryRef = useRef<string | null>(null);
  const { status, exactHits, meaningHits } = search;
  const { recordOpenedHit, recordClosedSearch, discardSearch } =
    useSearchRecording(SearchPlace.Spynet, search, endedQueryRef);
  const hits = [...exactHits, ...meaningHits];

  /**
   * The Tab key goes from the input to the chips, to the hits, and then out of
   * the search. Without this, it closes the popup, because the popup is not
   * next to the input in the document. The focus stays in the input for the
   * hits: Base UI only highlights the current one.
   */
  const handleTab = (event: ReactKeyboardEvent) => {
    const input = inputRef.current;
    const chip =
      filterRef.current?.querySelector<HTMLElement>("[tabindex='0']");
    if (!input || !chip) return;

    if (event.target === input) {
      // Only these two steps leave the search
      if (isInHitsRef.current !== event.shiftKey) return;

      event.preventDefault();
      chip.focus();
      return;
    }

    event.preventDefault();
    input.focus();
    isInHitsRef.current = !event.shiftKey;
    if (isInHitsRef.current && !input.hasAttribute("aria-activedescendant"))
      // Base UI has no function that highlights a hit
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
      );
  };

  const handleKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key === "Tab") handleTab(event);
    // The popup closes, thus a chip must not keep the focus
    if (event.key === "Escape") inputRef.current?.focus();
  };

  return (
    <Autocomplete.Root
      items={hits.length > 0 ? [...hits, ALL_RESULTS_ITEM] : []}
      // The server sorts and filters the hits, thus Base UI must show all of them
      filter={null}
      value={query}
      onValueChange={(value) => {
        setQuery(value);
        isInHitsRef.current = false;
        // Each new search is in all types, like in the menu of Ctrl+K
        if (value === "") setType(null);
      }}
      open={isOpenRequested && status !== SearchStatus.Idle}
      onOpenChange={(isOpen) => {
        setIsOpenRequested(isOpen);
        isInHitsRef.current = false;
        if (!isOpen) recordClosedSearch();
      }}
      openOnInputClick
    >
      {/* The seasonal decorations of the tile are drawn for this height */}
      <Autocomplete.InputGroup className="flex h-11.5 w-full items-center rounded-secondary border border-transparent bg-neutral-800 focus-within:border-white hover:border-neutral-600 focus-within:hover:border-white">
        <FaSearch
          aria-hidden
          className="mr-2 ml-3 size-4 flex-none text-brand-red-500"
        />

        <Autocomplete.Input
          ref={inputRef}
          onKeyDown={handleKeyDown}
          aria-label="Spynet durchsuchen"
          placeholder="Suche"
          className="size-full min-w-0 flex-1 bg-transparent text-white outline-hidden placeholder:text-neutral-500"
          autoCorrect="off"
          spellCheck="false"
          autoCapitalize="off"
          data-bwignore="true"
          data-1p-ignore="true"
          data-lpignore="true"
        />

        <Autocomplete.Clear
          aria-label="Suche löschen"
          className="flex h-full flex-none cursor-pointer items-center px-3 text-neutral-500 outline-hidden hover:text-brand-red-500 focus-visible:text-brand-red-500 active:text-brand-red-700"
        >
          <FaTimes className="size-4" />
        </Autocomplete.Clear>
      </Autocomplete.InputGroup>

      <Autocomplete.Portal>
        <Autocomplete.Positioner
          sideOffset={8}
          align="start"
          className="z-30 outline-hidden"
        >
          <Autocomplete.Popup
            onKeyDown={handleKeyDown}
            className="max-h-[min(var(--available-height),40rem)] w-(--anchor-width) max-w-(--available-width) scroll-pb-12 overflow-y-auto overscroll-contain rounded-secondary bg-neutral-800 shadow-lg shadow-black/50"
          >
            <SearchTypeFilter
              ref={filterRef}
              types={types}
              selectedTypes={type ? [type] : []}
              onSelect={([selectedType]) => setType(selectedType ?? null)}
              className="p-2"
            />

            <Autocomplete.Status>
              <StatusMessage search={search} />
            </Autocomplete.Status>

            <Autocomplete.List>
              {exactHits.map((hit) => (
                <SpynetSearchAutocompleteHit
                  key={hit.id}
                  hit={hit}
                  onSelect={recordOpenedHit}
                />
              ))}

              {meaningHits.length > 0 && (
                <Autocomplete.Group>
                  <Autocomplete.GroupLabel className="px-2 pt-3 pb-1 text-xs text-neutral-500">
                    Thematisch passend
                  </Autocomplete.GroupLabel>

                  {meaningHits.map((hit) => (
                    <SpynetSearchAutocompleteHit
                      key={hit.id}
                      hit={hit}
                      onSelect={recordOpenedHit}
                    />
                  ))}
                </Autocomplete.Group>
              )}

              {hits.length > 0 && (
                <AllResultsAutocompleteItem
                  query={search.query}
                  types={type ? [type] : types}
                  // The search continues on the results page, which records it
                  onSelect={discardSearch}
                  className="cursor-pointer border-t border-neutral-700 bg-neutral-800 p-2 text-white hover:bg-neutral-700 active:bg-neutral-600 data-highlighted:bg-neutral-700"
                />
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  );
};

interface StatusMessageProps {
  readonly search: SearchState<SpynetSearchHit>;
}

const StatusMessage = ({ search }: StatusMessageProps) => {
  const { status, exactHits, meaningHits, isComplete } = search;

  switch (status) {
    case SearchStatus.Idle:
      return null;

    case SearchStatus.Loading:
      return <LoadingRow />;

    case SearchStatus.Error:
      return <StatusRow>Die Suche ist fehlgeschlagen.</StatusRow>;

    case SearchStatus.Success:
      if (exactHits.length + meaningHits.length > 0) return null;

      return isComplete ? (
        <StatusRow>Keine Ergebnisse</StatusRow>
      ) : (
        <LoadingRow />
      );

    default:
      throw new Error(`Unknown status: ${status satisfies never}`);
  }
};

const LoadingRow = () => {
  return (
    <StatusRow>
      <AsciiSpinner />
      Suche läuft …
    </StatusRow>
  );
};

interface StatusRowProps {
  readonly children: ReactNode;
}

const StatusRow = ({ children }: StatusRowProps) => {
  return (
    <div className="flex items-center gap-2 p-2 text-neutral-500">
      {children}
    </div>
  );
};
