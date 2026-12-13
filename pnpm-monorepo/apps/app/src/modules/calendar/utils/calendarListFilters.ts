import {
  choiceFilter,
  defineListFilters,
} from "@/modules/common/utils/listFilters";
import { CalendarListStatus } from "@sam-monorepo/domain";

export const calendarListFilters = defineListFilters(
  {
    status: choiceFilter({
      label: "Status",
      choices: [
        { value: CalendarListStatus.Upcoming, label: "Kommend" },
        { value: CalendarListStatus.Past, label: "Vergangen" },
      ],
      defaultValue: CalendarListStatus.Upcoming,
    }),
  },
  { cursorPagination: true },
);
