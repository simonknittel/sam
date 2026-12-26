"use client";

import { FilterFrame } from "@/modules/common/components/layouts/SidebarLayout/Filters/FilterFrame";
import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import { useListFilterUpdate } from "@/modules/common/components/layouts/SidebarLayout/Filters/useListFilterUpdate";
import { getFilterParser } from "@/modules/common/utils/listFilters";
import type { SearchContentType } from "@sam-monorepo/domain";
import { useQueryState } from "nuqs";
import { useSearchContentTypes } from "../hooks/useSearchContentTypes";
import { searchResultFilters } from "../utils/searchResultFilters";
import { SearchTypeFilter } from "./SearchTypeFilter";

const { q: queryFilter, type: typeFilter } = searchResultFilters.fields;

export const SearchResultFilters = () => {
  const types = useSearchContentTypes(true);
  const { options, resetPagination } = useListFilterUpdate(typeFilter);
  const [selectedTypes, setSelectedTypes] = useQueryState(
    typeFilter.name,
    getFilterParser(typeFilter).withOptions(options),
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
    </>
  );
};
