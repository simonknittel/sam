import type { AppId, SearchContentType } from "@sam-monorepo/domain";
import {
  EVENT_SEARCH_CONTENT,
  EVENT_TEMPLATE_SEARCH_CONTENT,
} from "./contents/eventSearchContents.js";
import {
  CAREER_FLOW_SEARCH_CONTENT,
  GAME_MFD_DASHBOARD_SEARCH_CONTENT,
  ROLE_SEARCH_CONTENT,
  SHIP_VARIANT_SEARCH_CONTENT,
} from "./contents/otherSearchContents.js";
import {
  CITIZEN_SEARCH_CONTENT,
  NOTE_SEARCH_CONTENT,
  ORGANIZATION_SEARCH_CONTENT,
} from "./contents/spynetSearchContents.js";
import { TASK_SEARCH_CONTENT } from "./contents/taskSearchContents.js";
import {
  BRIEFING_PAGE_SEARCH_CONTENT,
  WIKI_PAGE_SEARCH_CONTENT,
} from "./contents/wikiSearchContents.js";
import type { SearchContentDefinition } from "./searchContentDefinition.js";

/**
 * Everything in the search index. A new type of content is one entry: then
 * the index job sends it, and all searches of its app find it.
 */
export const SEARCH_CONTENT_DEFINITIONS: readonly SearchContentDefinition[] = [
  CITIZEN_SEARCH_CONTENT,
  ORGANIZATION_SEARCH_CONTENT,
  NOTE_SEARCH_CONTENT,
  WIKI_PAGE_SEARCH_CONTENT,
  BRIEFING_PAGE_SEARCH_CONTENT,
  EVENT_SEARCH_CONTENT,
  EVENT_TEMPLATE_SEARCH_CONTENT,
  TASK_SEARCH_CONTENT,
  ROLE_SEARCH_CONTENT,
  SHIP_VARIANT_SEARCH_CONTENT,
  CAREER_FLOW_SEARCH_CONTENT,
  GAME_MFD_DASHBOARD_SEARCH_CONTENT,
];

/** The types that a search of all apps finds */
export const GLOBAL_SEARCH_CONTENT_TYPES: readonly SearchContentType[] =
  SEARCH_CONTENT_DEFINITIONS.filter(
    ({ loadVisibleIds }) => loadVisibleIds !== null,
  ).map(({ type }) => type);

export const getSearchContentTypesOfApp = (
  appId: AppId,
): readonly SearchContentType[] =>
  SEARCH_CONTENT_DEFINITIONS.filter(
    (definition) => definition.appId === appId,
  ).map(({ type }) => type);
