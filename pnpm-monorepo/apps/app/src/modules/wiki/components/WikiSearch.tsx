"use client";

import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Link } from "@/modules/common/components/Link";
import {
  ALL_RESULTS_ITEM,
  AllResultsAutocompleteItem,
} from "@/modules/search/components/AllResultsAutocompleteItem";
import { SearchHitLayout } from "@/modules/search/components/SearchHitLayout";
import { useSearchRecording } from "@/modules/search/hooks/useSearchRecording";
import {
  getSearchQueryOptions,
  useSearchTerms,
} from "@/modules/search/hooks/useSearchTerms";
import {
  getSearchState,
  SearchStatus,
} from "@/modules/search/utils/getSearchState";
import { api } from "@/trpc/react";
import { Autocomplete } from "@base-ui/react/autocomplete";
import type {
  WikiSearchPageResult,
  WikiSearchTagResult,
} from "@sam-monorepo/application";
import {
  SearchContentType,
  SearchMatchKind,
  SearchPlace,
  WikiScopeKind,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import { useRef, useState, type ReactNode } from "react";
import { FaSearch, FaTag } from "react-icons/fa";
import { buildWikiPageHref, buildWikiTagHref } from "../utils/wikiPageHref";
import { useWikiPageHrefMode } from "./WikiPageHrefModeProvider";
import { WikiPageIcon } from "./WikiPageIcon";

const RESULT_CLASS_NAME =
  "rounded-secondary p-2 outline-interaction-700 hover:bg-neutral-800 focus-visible:outline-2 active:bg-neutral-700 data-highlighted:bg-neutral-800";

interface Props {
  readonly className?: string;
  readonly compact?: boolean;
}

const useWikiSearch = (input: string) => {
  const { container, variantId } = useWikiPageHrefMode();
  // The pages of a wiki are one type, thus the search has no filter
  const terms = useSearchTerms(input, []);
  const scope = {
    container: container ?? undefined,
    variantId: variantId ?? undefined,
  };

  const exact = api.wiki.search.useQuery(
    { ...scope, query: terms.exact, match: SearchMatchKind.Exact },
    getSearchQueryOptions(terms.exact),
  );
  const meaning = api.wiki.search.useQuery(
    { ...scope, query: terms.meaning, match: SearchMatchKind.Meaning },
    getSearchQueryOptions(terms.meaning),
  );

  const search = getSearchState(terms, exact, meaning);

  return {
    search,
    tags:
      search.status === SearchStatus.Success ? (exact.data?.tags ?? []) : [],
  };
};

export const WikiSearch = ({ className, compact }: Props) => {
  const hrefMode = useWikiPageHrefMode();
  const [query, setQuery] = useState("");
  const [isOpenRequested, setIsOpenRequested] = useState(false);
  const { search, tags } = useWikiSearch(query);
  const endedQueryRef = useRef<string | null>(null);
  const { status, exactHits, meaningHits, isComplete } = search;
  const { recordOpenedHit, recordClosedSearch, discardSearch } =
    useSearchRecording(SearchPlace.Wiki, search, endedQueryRef);
  const pageCount = exactHits.length + meaningHits.length;
  const isEmpty = tags.length + pageCount === 0;
  /** The results page finds neither briefings nor only the pages of a variant */
  const hasAllResultsLink =
    hrefMode.scope === WikiScopeKind.Wiki && pageCount > 0;

  /**
   * Base UI lets a link result navigate by itself and keeps the popup open.
   * The sidebar survives the navigation, thus the popup must close here.
   */
  const close = () => setIsOpenRequested(false);

  const recordOpenedPage = (page: WikiSearchPageResult) =>
    recordOpenedHit({
      id: page.id,
      type: hrefMode.container
        ? SearchContentType.BriefingPage
        : SearchContentType.WikiPage,
      title: page.title,
      path: buildWikiPageHref(hrefMode, page),
    });

  return (
    <div className={className}>
      {compact ? (
        <span className="font-mono text-sm text-white/40 uppercase">
          Seiten durchsuchen
        </span>
      ) : (
        <h2 className="text-center font-mono text-xl font-bold uppercase">
          Seiten durchsuchen
        </h2>
      )}

      <Autocomplete.Root
        items={[
          ...tags,
          ...exactHits,
          ...meaningHits,
          ...(hasAllResultsLink ? [ALL_RESULTS_ITEM] : []),
        ]}
        // The server sorts and filters the results, thus Base UI must show all of them
        filter={null}
        value={query}
        onValueChange={setQuery}
        open={isOpenRequested && status !== SearchStatus.Idle}
        onOpenChange={(isOpen) => {
          setIsOpenRequested(isOpen);
          if (!isOpen) recordClosedSearch();
        }}
        openOnInputClick
        autoHighlight="always"
      >
        <div
          className={clsx("relative", {
            "mt-1": compact,
            "mt-4": !compact,
          })}
        >
          <FaSearch className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-neutral-500" />
          {/**
           * While the popup is open, Base UI hides the content around the
           * input from screen readers, thus a surrounding label cannot name it
           */}
          <Autocomplete.Input
            aria-label="Seiten durchsuchen"
            type="search"
            className="w-full rounded-secondary border border-neutral-800 bg-neutral-900 py-2 pr-3 pl-9 outline-interaction-700 hover:border-neutral-700 focus-visible:outline-2"
          />
        </div>

        <Autocomplete.Portal>
          <Autocomplete.Positioner
            sideOffset={8}
            align="start"
            className="z-30 outline-hidden"
          >
            <Autocomplete.Popup className="max-h-[min(var(--available-height),24rem)] w-(--anchor-width) max-w-(--available-width) scroll-pb-12 overflow-y-auto overscroll-contain rounded-secondary border border-neutral-800 bg-neutral-900 p-1 shadow-lg">
              <Autocomplete.Status>
                {(status === SearchStatus.Loading ||
                  (status === SearchStatus.Success &&
                    isEmpty &&
                    !isComplete)) && (
                  <div className="flex justify-center p-4">
                    <AsciiSpinner className="text-2xl text-neutral-500" />
                    <span className="sr-only">Suche läuft …</span>
                  </div>
                )}

                {status === SearchStatus.Error && (
                  <p className="p-2 text-sm text-neutral-400">
                    Die Suche ist fehlgeschlagen.
                  </p>
                )}

                {status === SearchStatus.Success && isEmpty && isComplete && (
                  <p className="p-2 text-sm text-neutral-400">Keine Treffer.</p>
                )}
              </Autocomplete.Status>

              <Autocomplete.List
                aria-label="Suchergebnisse"
                className="flex flex-col divide-y divide-neutral-800"
              >
                <ResultGroup label="Tags">
                  {tags.map((tag) => (
                    <TagResult
                      key={tag.id}
                      href={buildWikiTagHref(hrefMode, tag.id)}
                      tag={tag}
                      onSelect={() => {
                        discardSearch();
                        close();
                      }}
                    />
                  ))}
                </ResultGroup>

                <ResultGroup label="Seiten">
                  {exactHits.map((page) => (
                    <PageResult
                      key={page.id}
                      href={buildWikiPageHref(hrefMode, page)}
                      page={page}
                      onSelect={() => {
                        recordOpenedPage(page);
                        close();
                      }}
                      onOpenInNewTab={() => recordOpenedPage(page)}
                    />
                  ))}
                </ResultGroup>

                <ResultGroup label="Thematisch passend" isLabelVisible>
                  {meaningHits.map((page) => (
                    <PageResult
                      key={page.id}
                      href={buildWikiPageHref(hrefMode, page)}
                      page={page}
                      onSelect={() => {
                        recordOpenedPage(page);
                        close();
                      }}
                      onOpenInNewTab={() => recordOpenedPage(page)}
                    />
                  ))}
                </ResultGroup>

                {hasAllResultsLink && (
                  <AllResultsAutocompleteItem
                    query={search.query}
                    types={[SearchContentType.WikiPage]}
                    // The search continues on the results page, which records it
                    onSelect={() => {
                      discardSearch();
                      close();
                    }}
                    className={clsx(
                      RESULT_CLASS_NAME,
                      "bg-neutral-900 text-sm",
                    )}
                  />
                )}
              </Autocomplete.List>
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>
    </div>
  );
};

interface ResultGroupProps {
  readonly label: string;
  /** The tags and the pages show their type, thus they need no visible label */
  readonly isLabelVisible?: boolean;
  readonly children: ReactNode[];
}

const ResultGroup = ({
  label,
  isLabelVisible = false,
  children,
}: ResultGroupProps) => {
  if (children.length === 0) return null;

  return (
    <Autocomplete.Group className="flex flex-col divide-y divide-neutral-800">
      <Autocomplete.GroupLabel
        className={clsx({
          "px-2 pt-3 pb-1 text-xs text-neutral-500": isLabelVisible,
          "sr-only": !isLabelVisible,
        })}
      >
        {label}
      </Autocomplete.GroupLabel>
      {children}
    </Autocomplete.Group>
  );
};

interface TagResultProps {
  readonly href: string;
  readonly tag: WikiSearchTagResult;
  readonly onSelect: () => void;
}

const TagResult = ({ href, tag, onSelect }: TagResultProps) => {
  return (
    <Autocomplete.Item
      value={tag}
      render={<Link href={href} />}
      onClick={onSelect}
      title={`Alle Seiten mit dem Tag "${tag.name}" anzeigen`}
      className={clsx(RESULT_CLASS_NAME, "flex items-center gap-2")}
    >
      <FaTag className="size-3 flex-none text-neutral-500" />
      <span className="text-sm font-bold text-interaction-500">{tag.name}</span>
      <span className="text-xs text-neutral-500">Tag</span>
    </Autocomplete.Item>
  );
};

interface PageResultProps {
  readonly href: string;
  readonly page: WikiSearchPageResult;
  readonly onSelect: () => void;
  readonly onOpenInNewTab: () => void;
}

const PageResult = ({
  href,
  page,
  onSelect,
  onOpenInNewTab,
}: PageResultProps) => {
  const breadcrumb = page.breadcrumb.join(" › ");

  return (
    <Autocomplete.Item
      value={page}
      render={<Link href={href} />}
      onClick={onSelect}
      // The middle click is not a click event
      onAuxClick={(event) => {
        if (event.button === 1) onOpenInNewTab();
      }}
      className={clsx(RESULT_CLASS_NAME, "block text-sm")}
    >
      <SearchHitLayout
        icon={page.iconId ? <WikiPageIcon iconId={page.iconId} /> : null}
        title={page.markedTitle}
        source={null}
        details={breadcrumb ? [breadcrumb] : []}
        preview={page.preview}
        matchedTags={page.matchedTags}
        status={null}
      />
    </Autocomplete.Item>
  );
};
