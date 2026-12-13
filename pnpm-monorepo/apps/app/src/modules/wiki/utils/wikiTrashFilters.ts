import {
  defineListFilters,
  sortFilter,
  textFilter,
} from "@/modules/common/utils/listFilters";

export enum WikiTrashSort {
  DeletedDescending = "deleted-desc",
  DeletedAscending = "deleted-asc",
}

export const wikiTrashFilters = defineListFilters({
  q: textFilter({ label: "Seite" }),
  sort: sortFilter({
    choices: [
      { value: WikiTrashSort.DeletedDescending, label: "Neueste zuerst" },
      { value: WikiTrashSort.DeletedAscending, label: "Älteste zuerst" },
    ],
    defaultValue: WikiTrashSort.DeletedDescending,
  }),
});
