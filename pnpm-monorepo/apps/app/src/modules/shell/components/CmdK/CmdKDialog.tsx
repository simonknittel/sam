import { CommandMenuPage } from "@/modules/apps/utils/types";
import { SearchTypeFilter } from "@/modules/search/components/SearchTypeFilter";
import { useSearchContentTypes } from "@/modules/search/hooks/useSearchContentTypes";
import { useSearchPlaceholder } from "@/modules/search/hooks/useSearchPlaceholder";
import {
  AppId,
  SearchContentAge,
  type SearchContentType,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import { Command } from "cmdk";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEventHandler,
} from "react";
import { FaArrowLeft } from "react-icons/fa";
import "./CmdK.css";
import { useCmdKContext } from "./CmdKContext";
import { List } from "./List";

export const CmdKDialog = () => {
  const {
    open,
    setOpen,
    search,
    setSearch,
    searchType,
    setSearchType,
    pages,
    setPages,
  } = useCmdKContext();
  const page = pages.at(-1);
  const isSpynetSearch = page === CommandMenuPage.SpynetSearch;
  const types = useSearchContentTypes({
    isOpen: open,
    age: SearchContentAge.Current,
    appId: isSpynetSearch ? AppId.Spynet : undefined,
  });
  /** The other pages of the menu do not search in the content */
  const isContentSearch = page === undefined || isSpynetSearch;
  const isTypeFilterVisible = search.trim() !== "" && isContentSearch;
  const placeholder = useSearchPlaceholder(
    types,
    open && search === "" && isContentSearch,
  );

  /**
   * The entry that Enter opens. An empty value makes cmdk select the first
   * entry that it adds to the list. cmdk itself does this only for a new text,
   * thus a new filter would leave the list without a selected entry.
   */
  const [selectedEntry, setSelectedEntry] = useState("");
  if (!open && selectedEntry !== "") setSelectedEntry("");

  const selectType = ([type]: SearchContentType[]) => {
    setSearchType(type ?? null);
    setSelectedEntry("");
  };

  const inputRef = useRef<HTMLInputElement>(null);
  const filterRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  /**
   * cmdk scrolls before its entries get the new value of `selectedEntry`, thus
   * its list stays one entry behind the arrow keys. The pointer also selects
   * an entry, and the list must not move below the pointer.
   */
  /* eslint-disable react-you-might-not-need-an-effect/no-event-handler -- cmdk scrolls after its event handler, and this would undo a jump to the first or last entry. */
  useEffect(() => {
    if (selectedEntry === "") return;

    const entry = listRef.current?.querySelector(
      `[cmdk-item][data-value="${CSS.escape(selectedEntry)}"]`,
    );
    if (entry && !entry.matches(":hover"))
      entry.scrollIntoView({ block: "nearest" });
  }, [selectedEntry]);
  /* eslint-enable react-you-might-not-need-an-effect/no-event-handler */

  /**
   * The Tab key goes from the chips to the hits, and from there to the input.
   * The list of cmdk is not a stop of the Tab key, but it accepts the focus:
   * the arrow keys and Enter then operate like in the input.
   */
  const moveFocusForward = (event: KeyboardEvent) => {
    const isInFilter = filterRef.current?.contains(document.activeElement);
    const isInList = document.activeElement === listRef.current;
    if (!isInFilter && !isInList) return;

    event.preventDefault();
    (isInFilter ? listRef : inputRef).current?.focus();
  };

  /** The text belongs to the page, thus the page before starts without it */
  const goBack = () => {
    setPages((pages) => pages.slice(0, -1));
    setSearch("");
  };

  const handleBack: MouseEventHandler<HTMLButtonElement> = (e) => {
    e.preventDefault();
    goBack();
  };

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      overlayClassName="cmdk"
      contentClassName="cmdk"
      onKeyDown={(e) => {
        if (e.key === "Tab" && !e.shiftKey) moveFocusForward(e);
        if (pages.length === 0) return;

        if (e.key === "Escape" || (e.key === "Backspace" && !search)) {
          e.preventDefault();
          goBack();
        }
      }}
      // The list filters its entries itself: cmdk sorts the list again when
      // entries arrive later, and this moves the hits of the search
      shouldFilter={false}
      value={selectedEntry}
      onValueChange={setSelectedEntry}
      label="Navigation"
    >
      <div className="relative">
        <Command.Input
          ref={inputRef}
          value={search}
          onValueChange={setSearch}
          placeholder={placeholder}
          className={clsx("p-4", {
            "pl-10": pages.length > 0,
          })}
        />

        {pages.length > 0 && (
          <button
            className="absolute top-1/2 left-2 -translate-y-1/2 rounded-sm border border-neutral-700 bg-neutral-700/50 p-1 text-xs hover:bg-neutral-500/50 focus-visible:bg-neutral-500/50 focus-visible:outline-hidden"
            type="button"
            onClick={handleBack}
          >
            <FaArrowLeft />
          </button>
        )}
      </div>

      {isTypeFilterVisible && (
        <SearchTypeFilter
          ref={filterRef}
          types={types}
          selectedTypes={searchType ? [searchType] : []}
          onSelect={selectType}
          className="mx-3 mb-2 p-1"
        />
      )}

      <List ref={listRef} />
    </Command.Dialog>
  );
};
