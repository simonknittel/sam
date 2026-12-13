import {
  choiceFilter,
  defineListFilters,
} from "@/modules/common/utils/listFilters";

export enum CycleListStatus {
  Open = "open",
  Closed = "closed",
}

export const cycleListFilters = defineListFilters({
  status: choiceFilter({
    label: "Status",
    choices: [
      { value: CycleListStatus.Open, label: "Offen" },
      { value: CycleListStatus.Closed, label: "Geschlossen" },
    ],
    defaultValue: CycleListStatus.Open,
  }),
});
