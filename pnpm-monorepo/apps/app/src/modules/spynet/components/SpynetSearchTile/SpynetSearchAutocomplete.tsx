"use client";

import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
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
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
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
  const endedQueryRef = useRef<string | null>(null);
  const { status, exactHits, meaningHits } = search;
  const { recordOpenedHit, recordClosedSearch } = useSearchRecording(
    SearchPlace.Spynet,
    search,
    endedQueryRef,
  );

  /**
   * The popup is not next to the input in the document. Without this, the Tab
   * key goes past the chips and closes the popup.
   */
  const handleKeyDown = (event: KeyboardEvent) => {
    const input = inputRef.current;
    const firstChip = filterRef.current?.querySelector("button");
    if (!input || !firstChip) return;

    if (event.key === "Escape") {
      input.focus();
    } else if (event.key === "Tab") {
      const [start, end] = event.shiftKey
        ? [firstChip, input]
        : [input, firstChip];
      if (event.target !== start) return;

      event.preventDefault();
      end.focus();
    }
  };

  return (
    <Autocomplete.Root
      items={[...exactHits, ...meaningHits]}
      // The server sorts and filters the hits, thus Base UI must show all of them
      filter={null}
      value={query}
      onValueChange={(value) => {
        setQuery(value);
        // Each new search is in all types, like in the menu of Ctrl+K
        if (value === "") setType(null);
      }}
      open={isOpenRequested && status !== SearchStatus.Idle}
      onOpenChange={(isOpen) => {
        setIsOpenRequested(isOpen);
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
            className="max-h-[min(var(--available-height),40rem)] w-(--anchor-width) max-w-(--available-width) overflow-y-auto overscroll-contain rounded-secondary bg-neutral-800 shadow-lg shadow-black/50"
          >
            <SearchTypeFilter
              ref={filterRef}
              types={types}
              selectedType={type}
              onSelect={setType}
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
