"use client";

import { FilterFrame } from "@/modules/common/components/layouts/SidebarLayout/Filters/FilterFrame";
import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import { useListFilterUpdate } from "@/modules/common/components/layouts/SidebarLayout/Filters/useListFilterUpdate";
import { getFilterParser } from "@/modules/common/utils/listFilters";
import {
  OUTDATABLE_SEARCH_CONTENT_TYPES,
  SearchContentAge,
  type SearchContentType,
} from "@sam-monorepo/domain";
import { useQueryState } from "nuqs";
import { useSearchContentTypes } from "../hooks/useSearchContentTypes";
import { searchResultFilters } from "../utils/searchResultFilters";
import { SearchTypeFilter } from "./SearchTypeFilter";

const {
  q: queryFilter,
  type: typeFilter,
  age: ageFilter,
} = searchResultFilters.fields;

export const SearchResultFilters = () => {
  const { options, resetPagination } = useListFilterUpdate(typeFilter);
  const [selectedTypes, setSelectedTypes] = useQueryState(
    typeFilter.name,
    getFilterParser(typeFilter).withOptions(options),
  );

  const [age] = useQueryState(ageFilter.name, getFilterParser(ageFilter));
  const types = useSearchContentTypes({ isOpen: true }).filter(
    (type) =>
      age !== SearchContentAge.Outdated ||
      OUTDATABLE_SEARCH_CONTENT_TYPES.has(type) ||
      // The user can still remove it
      selectedTypes.includes(type),
  );

  const selectTypes = (newTypes: SearchContentType[]) => {
    void setSelectedTypes(newTypes);
    resetPagination();
  };

  return (
    <>
      <TextSearchFilter filter={queryFilter} />

      {/* One type is the same as all types */}
      {types.length > 1 && (
        <FilterFrame label={typeFilter.label}>
          <SearchTypeFilter
            types={types}
            selectedTypes={types.filter((type) => selectedTypes.includes(type))}
            onSelect={selectTypes}
            isMultiple
            className="mt-1 flex-wrap p-1"
          />
        </FilterFrame>
      )}

      <RadioFilter filter={ageFilter} />
    </>
  );
};
