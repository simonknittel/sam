import {
  choiceFilter,
  defineListFilters,
  textFilter,
} from "@/modules/common/utils/listFilters";
import {
  RecordStatus,
  statusFilter,
} from "@/modules/common/utils/statusFilter";
import {
  EventTemplateSharing,
  EventTemplateStatus,
} from "@sam-monorepo/application";

/** The value of the owner filter for all owners */
export const ALL_OWNERS = "";

/**
 * Only server components import this file: a client module must not import a
 * value from the package `application`.
 */
export const eventTemplateListFilters = defineListFilters({
  q: textFilter({ label: "Name oder Beschreibung" }),
  sharing: choiceFilter({
    label: "Freigabe",
    choices: [
      { value: EventTemplateSharing.All, label: "Alle" },
      { value: EventTemplateSharing.Personal, label: "Persönlich" },
      { value: EventTemplateSharing.Shared, label: "Geteilt" },
    ],
    defaultValue: EventTemplateSharing.All,
  }),
  status: statusFilter({
    [RecordStatus.Active]: EventTemplateStatus.Active,
    [RecordStatus.Deleted]: EventTemplateStatus.Deleted,
    [RecordStatus.All]: EventTemplateStatus.All,
  }),
  /** The choices are the owners of the templates */
  owner: choiceFilter({ label: "Besitzer", defaultValue: ALL_OWNERS }),
});
