import {
  dateRangeFilter,
  defineListFilters,
  multiChoiceFilter,
  textFilter,
} from "@/modules/common/utils/listFilters";
import {
  UPLOAD_USAGE_TYPE_LABELS,
  UploadUsageType,
} from "@sam-monorepo/domain";

export const uploadListFilters = defineListFilters(
  {
    q: textFilter({ label: "Dateiname" }),
    period: dateRangeFilter({
      label: "Hochgeladen",
      fromName: "from",
      toName: "to",
    }),
    usage: multiChoiceFilter({
      label: "Verwendung",
      choices: Object.values(UploadUsageType).map((usage) => ({
        value: usage,
        label: UPLOAD_USAGE_TYPE_LABELS[usage],
      })),
    }),
    /** The choices are the authors of the uploads */
    createdById: multiChoiceFilter({ label: "Hochgeladen von" }),
  },
  { cursorPagination: true },
);
