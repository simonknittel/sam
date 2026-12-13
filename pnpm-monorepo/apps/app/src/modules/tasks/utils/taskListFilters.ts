import {
  choiceFilter,
  defineListFilters,
} from "@/modules/common/utils/listFilters";
import { TaskListStatus } from "@sam-monorepo/application";

/**
 * Only server components import this file: a client module must not import a
 * value from the package `application`.
 */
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
        { value: "all", label: "Alle" },
        { value: "yes", label: "Mir" },
      ],
      defaultValue: "all",
    }),
    managed_by: choiceFilter({
      label: "Verwaltet von",
      choices: [
        { value: "all", label: "Alle" },
        { value: "me", label: "Mir" },
      ],
      defaultValue: "all",
    }),
  },
  { cursorPagination: true },
);
