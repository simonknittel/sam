import {
  dateRangeFilter,
  defineListFilters,
  textFilter,
} from "@/modules/common/utils/listFilters";

export const manualNotificationListFilters = defineListFilters(
  {
    search: textFilter({ label: "Titel oder Text" }),
    period: dateRangeFilter({
      label: "Zeitraum",
      fromName: "from",
      toName: "to",
    }),
  },
  { cursorPagination: true },
);
