import {
  choiceFilter,
  defineListFilters,
} from "@/modules/common/utils/listFilters";
import {
  EventListStatus,
  EventParticipationFilter,
  EventTypeFilter,
} from "@sam-monorepo/application";

/**
 * Only server components import this file: a client module must not import a
 * value from the package `application`.
 */
export const eventListFilters = defineListFilters(
  {
    status: choiceFilter({
      label: "Status",
      choices: [
        { value: EventListStatus.Open, label: "Offen" },
        { value: EventListStatus.New, label: "Neu" },
        { value: EventListStatus.Closed, label: "Geschlossen" },
      ],
      defaultValue: EventListStatus.Open,
    }),
    participating: choiceFilter({
      label: "Zugesagt von",
      choices: [
        { value: EventParticipationFilter.All, label: "Alle" },
        { value: EventParticipationFilter.Me, label: "Mir" },
      ],
      defaultValue: EventParticipationFilter.All,
    }),
    type: choiceFilter({
      label: "Typ",
      choices: [
        { value: EventTypeFilter.All, label: "Alle" },
        { value: EventTypeFilter.App, label: "App" },
        { value: EventTypeFilter.Discord, label: "Discord" },
      ],
      defaultValue: EventTypeFilter.All,
    }),
  },
  { cursorPagination: true },
);
