import {
  choiceFilter,
  defineListFilters,
  sortFilter,
  textFilter,
} from "@/modules/common/utils/listFilters";

export enum WikiReportStatus {
  Open = "open",
  Resolved = "resolved",
  All = "all",
}

export enum WikiReportSort {
  CreatedDescending = "created-desc",
  CreatedAscending = "created-asc",
}

export const wikiReportFilters = defineListFilters({
  q: textFilter({ label: "Seite oder Melder" }),
  status: choiceFilter({
    label: "Status",
    choices: [
      { value: WikiReportStatus.Open, label: "Offen" },
      { value: WikiReportStatus.Resolved, label: "Bearbeitet" },
      { value: WikiReportStatus.All, label: "Alle" },
    ],
    defaultValue: WikiReportStatus.Open,
  }),
  sort: sortFilter({
    choices: [
      { value: WikiReportSort.CreatedDescending, label: "Neueste zuerst" },
      { value: WikiReportSort.CreatedAscending, label: "Älteste zuerst" },
    ],
    defaultValue: WikiReportSort.CreatedDescending,
  }),
});
