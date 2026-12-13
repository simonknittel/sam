import { getDateRangeFilter } from "@/modules/common/utils/getDateRangeFilter";
import {
  dateRangeFilter,
  defineListFilters,
  multiChoiceFilter,
  type DateRangeValue,
  type FilterChoice,
} from "@/modules/common/utils/listFilters";
import type { Citizen } from "@sam-monorepo/database/browser";
import { getCitizenDisplayName } from "@sam-monorepo/domain";

/** The type choices and the actors differ for each list of activity */
export const activityListFilters = defineListFilters(
  {
    period: dateRangeFilter({ label: "Zeitraum" }),
    type: multiChoiceFilter({ label: "Typ" }),
    actor: multiChoiceFilter({ label: "Akteur" }),
  },
  { cursorPagination: true },
);

export const toActivityFilterChoices = (
  typeChoices: readonly FilterChoice[],
  actors: readonly Pick<Citizen, "id" | "handle" | "deletedAt">[],
) => ({
  type: typeChoices,
  actor: actors.map((actor) => ({
    value: actor.id,
    label: getCitizenDisplayName(actor),
  })),
});

export type ActivityFilterChoices = ReturnType<typeof toActivityFilterChoices>;

export interface ActivityFilters {
  /** `null` for all types */
  readonly types: string[] | null;
  readonly actorIds: string[] | null;
  readonly createdAt: { gte?: Date; lt?: Date };
}

const toFilterValues = (values: string[]) =>
  values.length > 0 ? values : null;

export const getActivityFilters = (values: {
  readonly type: string[];
  readonly actor: string[];
  readonly period: DateRangeValue;
}): ActivityFilters => ({
  types: toFilterValues(values.type),
  actorIds: toFilterValues(values.actor),
  createdAt: getDateRangeFilter(values.period.from, values.period.to),
});
