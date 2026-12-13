import {
  defineListFilters,
  sortFilter,
} from "@/modules/common/utils/listFilters";

export enum EventSummarySort {
  NameAscending = "name-asc",
  NameDescending = "name-desc",
  CountDescending = "count-desc",
  CountAscending = "count-asc",
}

/** One sort for the summaries of the roles and the tags of the participants */
export const eventSummaryFilters = defineListFilters({
  sort: sortFilter({
    choices: [
      { value: EventSummarySort.NameAscending, label: "Name A - Z" },
      { value: EventSummarySort.NameDescending, label: "Name Z - A" },
      { value: EventSummarySort.CountDescending, label: "Anzahl ↓" },
      { value: EventSummarySort.CountAscending, label: "Anzahl ↑" },
    ],
    defaultValue: EventSummarySort.NameAscending,
  }),
});
