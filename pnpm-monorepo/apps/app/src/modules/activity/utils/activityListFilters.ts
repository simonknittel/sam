import {
  dateRangeFilter,
  defineListFilters,
  multiChoiceFilter,
  type DateRangeValue,
} from "@/modules/common/utils/listFilters";
import { getDateRangeFilter } from "@/modules/common/utils/getDateRangeFilter";

/** The type choices and the actors differ for each list of activity */
export const activityListFilters = defineListFilters(
  {
    period: dateRangeFilter({
      label: "Zeitraum",
      fromName: "from",
      toName: "to",
    }),
    type: multiChoiceFilter({ label: "Typ" }),
    actor: multiChoiceFilter({ label: "Akteur" }),
  },
  { cursorPagination: true },
);

/**
 * The lists come from the URL, so without a ceiling anyone could hand the
 * database an arbitrarily long `IN`.
 */
const MAX_FILTER_VALUES = 100;

const limitFilterValues = (values: readonly string[]) =>
  values.length > 0 ? values.slice(0, MAX_FILTER_VALUES) : null;

export interface ActivityFilters {
  /** `null` for all types */
  readonly types: string[] | null;
  readonly actorIds: string[] | null;
  readonly createdAt: { gte?: Date; lt?: Date };
}

export const getActivityFilters = (values: {
  readonly type: readonly string[];
  readonly actor: readonly string[];
  readonly period: DateRangeValue;
}): ActivityFilters => ({
  types: limitFilterValues(values.type),
  actorIds: limitFilterValues(values.actor),
  createdAt: getDateRangeFilter(values.period.from, values.period.to),
});

export const hasActiveActivityFilters = (filters: ActivityFilters) =>
  Boolean(
    filters.types ||
    filters.actorIds ||
    filters.createdAt.gte ||
    filters.createdAt.lt,
  );
