import {
  choiceFilter,
  defineListFilters,
} from "@/modules/common/utils/listFilters";
import {
  TaskAcceptedFilter,
  TaskListStatus,
  TaskManagerFilter,
} from "@sam-monorepo/application";

export const taskListFilters = defineListFilters(
  {
    status: choiceFilter({
      label: "Status",
      choices: [
        { value: TaskListStatus.Open, label: "Offen" },
        { value: TaskListStatus.New, label: "Neu" },
        { value: TaskListStatus.Closed, label: "Geschlossen" },
      ],
      defaultValue: TaskListStatus.Open,
    }),
    accepted: choiceFilter({
      label: "Angenommen von",
      choices: [
        { value: TaskAcceptedFilter.All, label: "Alle" },
        { value: TaskAcceptedFilter.Yes, label: "Mir" },
      ],
      defaultValue: TaskAcceptedFilter.All,
    }),
    managed_by: choiceFilter({
      label: "Verwaltet von",
      choices: [
        { value: TaskManagerFilter.All, label: "Alle" },
        { value: TaskManagerFilter.Me, label: "Mir" },
      ],
      defaultValue: TaskManagerFilter.All,
    }),
  },
  { cursorPagination: true },
);
