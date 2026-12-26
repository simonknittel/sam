import {
  choiceFilter,
  defineListFilters,
  multiChoiceFilter,
  textFilter,
} from "@/modules/common/utils/listFilters";
import { SearchContentAge, SearchContentType } from "@sam-monorepo/domain";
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
    age: choiceFilter({
      label: "Aktualität",
      choices: [
        { value: SearchContentAge.Current, label: "Aktuell" },
        { value: SearchContentAge.Outdated, label: "Vergangen" },
      ],
      defaultValue: SearchContentAge.Current,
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
  age = SearchContentAge.Current,
) =>
  serializeSearchResultFilters("/app/search", {
    q: query,
    type: types,
    age,
  });
