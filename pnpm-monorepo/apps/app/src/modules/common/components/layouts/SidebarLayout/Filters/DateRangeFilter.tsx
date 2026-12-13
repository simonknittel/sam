"use client";

import { DateInput } from "@/modules/common/components/form/DateInput";
import {
  getFilterParser,
  type DateRangeFilterField,
} from "@/modules/common/utils/listFilters";
import { useQueryStates } from "nuqs";
import { FilterFrame } from "./FilterFrame";
import { useListFilterUpdate } from "./useListFilterUpdate";

interface Props {
  readonly filter: DateRangeFilterField;
}

/**
 * Which instants the days of the URL start and end at is a question for whoever
 * reads them — the browser has no business deciding it from its own time zone.
 */
export const DateRangeFilter = ({ filter }: Props) => {
  const { fromName, toName } = filter;
  const { options, resetPagination } = useListFilterUpdate(filter);

  const [range, setRange] = useQueryStates(getFilterParser(filter), options);
  const from = range[fromName];
  const to = range[toName];

  const setBound = (name: string, value: string) => {
    void setRange({ [name]: value === "" ? null : value });
    resetPagination();
  };

  return (
    <FilterFrame label={filter.label}>
      <div className="mt-1 flex flex-col gap-2">
        <DateInput
          label="Von"
          labelClassName="text-sm text-white/60"
          value={from ?? ""}
          max={to ?? undefined}
          onChange={(event) => setBound(fromName, event.target.value)}
          className="mt-1"
        />

        <DateInput
          label="Bis"
          labelClassName="text-sm text-white/60"
          value={to ?? ""}
          min={from ?? undefined}
          onChange={(event) => setBound(toName, event.target.value)}
          className="mt-1"
        />
      </div>
    </FilterFrame>
  );
};
