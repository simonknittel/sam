/**
 * The types of content in the search index. The index stores the values: a
 * changed value makes the index job send all content of the type again.
 */
export enum SearchContentType {
  Citizen = "citizen",
  Organization = "organization",
  Note = "note",
  WikiPage = "wiki_page",
  /** The pages of the briefings of the events and of the event templates */
  BriefingPage = "briefing_page",
  Event = "event",
  EventTemplate = "event_template",
  Task = "task",
  Role = "role",
  ShipVariant = "ship_variant",
  CareerFlow = "career_flow",
  GameMfdDashboard = "game_mfd_dashboard",
}

/**
 * The IDs of a citizen that have their own read permission. Without it, the
 * search does not find a citizen by them. The values are the names of the
 * fields in the index.
 */
export enum RestrictedKeywordKind {
  DiscordId = "discord_ids",
  TeamspeakId = "teamspeak_ids",
}

/** Why an item is past or closed. The index also stores these values. */
export enum SearchContentStatus {
  /** An event that is over */
  Past = "past",
  Completed = "completed",
  Cancelled = "cancelled",
  Expired = "expired",
}

export enum SearchContentAge {
  /** All items without a `SearchContentStatus` */
  Current = "current",
  /** Only the items with a `SearchContentStatus` */
  Outdated = "outdated",
}

/** The types whose items can have a `SearchContentStatus` */
export const OUTDATABLE_SEARCH_CONTENT_TYPES: ReadonlySet<SearchContentType> =
  new Set([SearchContentType.Event, SearchContentType.Task]);

/** Why a hit is in the results */
export enum SearchMatchKind {
  /** The words of the search are in the content */
  Exact = "exact",
  /** A language model finds the content similar to the search */
  Meaning = "meaning",
}

/** Where a user searches */
export enum SearchPlace {
  /** The menu of Ctrl+K, in the content of all apps */
  CommandMenu = "command_menu",
  Spynet = "spynet",
  /** Also the briefings and the wiki on the pages of the ship variants */
  Wiki = "wiki",
  /** The page with all results. A search of the other places continues there. */
  ResultsPage = "results_page",
  Mcp = "mcp",
}

/** The start of the names of the indexes of the search engine */
export const DEFAULT_SEARCH_INDEX_PREFIX = "sam";

export const SEARCH_QUERY_MINIMUM_LENGTH = 2;
export const SEARCH_QUERY_MAXIMUM_LENGTH = 200;

/**
 * The search engine counts and gives at most this number of exact hits (the
 * default of `maxTotalHits` of Meilisearch)
 */
export const SEARCH_MAXIMUM_RESULTS = 1_000;

/**
 * The marks around the matched words in the titles and the previews of the
 * hits. Control characters do not occur in the content, thus a split at them
 * is unambiguous (HTML tags can occur in the content).
 */
export const SEARCH_MARK_START = "\u0001";
export const SEARCH_MARK_END = "\u0002";
