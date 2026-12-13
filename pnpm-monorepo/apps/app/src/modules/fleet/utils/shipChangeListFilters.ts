import {
  choiceFilter,
  defineListFilters,
} from "@/modules/common/utils/listFilters";
import { ShipChangeFilter } from "@sam-monorepo/application";

export const shipChangeListFilters = defineListFilters(
  {
    changeType: choiceFilter({
      label: "Typ",
      choices: [
        { value: ShipChangeFilter.Both, label: "Alle" },
        { value: ShipChangeFilter.Creation, label: "Erstellt" },
        { value: ShipChangeFilter.Deletion, label: "Gelöscht" },
      ],
      defaultValue: ShipChangeFilter.Both,
    }),
  },
  { cursorPagination: true },
);
