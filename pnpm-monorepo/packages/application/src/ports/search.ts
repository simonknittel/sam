import type {
  RestrictedKeywordKind,
  SearchContentStatus,
  SearchContentType,
} from "@sam-monorepo/domain";

/** One item of SAM, as the search index stores it */
export interface SearchContent {
  readonly type: SearchContentType;
  readonly id: string;
  readonly title: string;
  /** Other names of the item, for example its Spectrum ID */
  readonly keywords: readonly string[];
  /** Other names that only a scope with their kind finds */
  readonly restrictedKeywords?: Readonly<
    Record<RestrictedKeywordKind, readonly string[]>
  >;
  readonly tags: readonly string[];
  readonly body: string;
  /** Tells similar hits apart, for example the path of a wiki page */
  readonly context: string | null;
  /** The date that the hit shows, for example the start of an event */
  readonly date: Date | null;
  /** The page of the item, relative to the base URL of SAM */
  readonly path: string;
  /** Null for a current item. The other items appear below the current ones. */
  readonly status: SearchContentStatus | null;
  /** Whether the search by meaning finds the item */
  readonly hasMeaning: boolean;
}

/**
 * The search finds only the items of the scope. The search index does not know
 * the permissions: the caller gives the items that the actor can see. With an
 * empty scope, the search finds nothing.
 */
export interface SearchEngineScope {
  /** All items of these types */
  readonly types: readonly SearchContentType[];
  /** Also the items with these ids */
  readonly ids: readonly string[];
  /** The search finds and gives no restricted keywords of the other kinds */
  readonly restrictedKeywordKinds: readonly RestrictedKeywordKind[];
}

export interface SearchEngineRequest {
  readonly query: string;
  readonly scope: SearchEngineScope;
  readonly limit: number;
}

export interface SearchEnginePageRequest extends Omit<
  SearchEngineRequest,
  "limit"
> {
  /** 1 for the first page */
  readonly page: number;
  readonly pageSize: number;
}

export interface SearchEngineHit {
  readonly type: SearchContentType;
  readonly id: string;
  readonly title: string;
  /** The title with `SEARCH_MARK_START` and `SEARCH_MARK_END` around the matches */
  readonly markedTitle: string;
  /** The keywords and the tags that match, without marks */
  readonly matchedKeywords: readonly string[];
  readonly matchedTags: readonly string[];
  readonly context: string | null;
  readonly date: Date | null;
  readonly path: string;
  readonly status: SearchContentStatus | null;
  /**
   * The text around the first match, with marks. For a hit by meaning, the
   * passage that fits, without marks. Null when the text does not match.
   */
  readonly preview: string | null;
}

export interface SearchEnginePage {
  /**
   * With a longer preview than the hits of `findExact()`. It is the start of
   * the text when the text does not match.
   */
  readonly hits: SearchEngineHit[];
  /** Of all pages, at most `SEARCH_MAXIMUM_RESULTS` */
  readonly totalCount: number;
}

/** Reads the search index. All functions throw when it cannot be reached. */
export interface SearchEngine {
  /** The items that contain the words of the search, the best match first */
  readonly findExact: (
    request: SearchEngineRequest,
  ) => Promise<SearchEngineHit[]>;
  /** The same items as `findExact()`, in pages */
  readonly findExactPage: (
    request: SearchEnginePageRequest,
  ) => Promise<SearchEnginePage>;
  /**
   * The items whose text is similar to the search, the best match first.
   * Empty when no item is similar enough.
   */
  readonly findByMeaning: (
    request: SearchEngineRequest,
  ) => Promise<SearchEngineHit[]>;
}

export interface SearchIndexSynchronization {
  readonly updatedCount: number;
  readonly deletedCount: number;
}

export interface SearchIndexState {
  /**
   * The start of the oldest change that the search index still processes. Null
   * when it processed all changes.
   */
  readonly busySince: Date | null;
  /**
   * The error codes of the changes that the search index refused in the last
   * minutes. It processes the changes later, thus the function that sent them
   * did not throw.
   */
  readonly recentErrorCodes: readonly string[];
}

/** Writes the search index. All functions throw when it cannot be reached. */
export interface SearchIndex {
  readonly getState: () => Promise<SearchIndexState>;
  /**
   * Makes the search index the same as the contents: it sends the new and the
   * changed items, and deletes the items that are not in the contents. The
   * search index processes the changes after the function returns.
   */
  readonly synchronize: (
    contents: readonly SearchContent[],
  ) => Promise<SearchIndexSynchronization>;
}
