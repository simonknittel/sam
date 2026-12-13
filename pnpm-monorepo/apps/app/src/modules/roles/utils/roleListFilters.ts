import {
  choiceFilter,
  defineListFilters,
  multiChoiceFilter,
  sortFilter,
  textFilter,
} from "@/modules/common/utils/listFilters";

export enum RoleListFilter {
  All = "all",
  HasInheritance = "has-inheritance",
  HasLevel = "has-level",
  HasCitizen = "has-citizen",
  NoCitizen = "no-citizen",
}

export enum RoleListSort {
  NameAscending = "name-asc",
  NameDescending = "name-desc",
  InheritanceCountDescending = "inherits-desc",
  InheritanceCountAscending = "inherits-asc",
  CitizenCountDescending = "citizen-desc",
  CitizenCountAscending = "citizen-asc",
}

export const roleListFilters = defineListFilters({
  q: textFilter({ label: "Name" }),
  filter: choiceFilter({
    label: "Filter",
    choices: [
      { value: RoleListFilter.All, label: "Alle" },
      { value: RoleListFilter.HasInheritance, label: "Vererbungen" },
      { value: RoleListFilter.HasLevel, label: "Level" },
      { value: RoleListFilter.HasCitizen, label: "Citizen" },
      { value: RoleListFilter.NoCitizen, label: "Keine Citizen" },
    ],
    defaultValue: RoleListFilter.All,
  }),
  /** The choices are the tags of the roles */
  tags: multiChoiceFilter({ label: "Tags" }),
  sort: sortFilter({
    choices: [
      { value: RoleListSort.NameAscending, label: "Name A - Z" },
      { value: RoleListSort.NameDescending, label: "Name Z - A" },
      {
        value: RoleListSort.InheritanceCountDescending,
        label: "Anzahl Vererbungen ↓",
      },
      {
        value: RoleListSort.InheritanceCountAscending,
        label: "Anzahl Vererbungen ↑",
      },
      {
        value: RoleListSort.CitizenCountDescending,
        label: "Anzahl Citizen ↓",
      },
      { value: RoleListSort.CitizenCountAscending, label: "Anzahl Citizen ↑" },
    ],
    defaultValue: RoleListSort.NameAscending,
  }),
});

export const roleTagListFilters = defineListFilters({
  q: textFilter({ label: "Name" }),
});
