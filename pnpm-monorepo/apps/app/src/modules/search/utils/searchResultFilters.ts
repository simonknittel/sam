import {
  defineListFilters,
  multiChoiceFilter,
  textFilter,
} from "@/modules/common/utils/listFilters";
import { SearchContentType } from "@sam-monorepo/domain";
import { createSerializer } from "nuqs/server";
import { SEARCH_CONTENT_TYPE_DISPLAYS } from "./searchContentTypes";

export const searchResultFilters = defineListFilters(
  {
    q: textFilter({ label: "Suchbegriff" }),
    type: multiChoiceFilter({
      label: "Quelle",
      choices: Object.values(SearchContentType).map((type) => ({
        value: type,
        label: SEARCH_CONTENT_TYPE_DISPLAYS[type].pluralLabel,
      })),
    }),
  },
  { cursorPagination: true },
);

const serializeSearchResultFilters = createSerializer(
  searchResultFilters.parsers,
);

/** @param types Empty: the results of all types */
export const getSearchResultsHref = (
  query: string,
  types: readonly SearchContentType[],
) => serializeSearchResultFilters("/app/search", { q: query, type: types });
