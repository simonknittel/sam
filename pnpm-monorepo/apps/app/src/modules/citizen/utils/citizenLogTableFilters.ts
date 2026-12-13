import {
  defineListFilters,
  multiChoiceFilter,
  sortFilter,
} from "@/modules/common/utils/listFilters";
import { CitizenLogTableSort, ConfirmationValue } from "@sam-monorepo/domain";

/**
 * The notes table uses the note type and the classification level, the table
 * of the other logs uses the type. The sidebar shows only the choices that
 * the entries of the viewer have.
 */
export const citizenLogTableFilters = defineListFilters(
  {
    note_type: multiChoiceFilter({ label: "Notizart" }),
    classification_level: multiChoiceFilter({ label: "Geheimhaltungsstufe" }),
    type: multiChoiceFilter({ label: "Merkmal" }),
    confirmation: multiChoiceFilter({
      label: "Bestätigungsstatus",
      choices: [
        { value: ConfirmationValue.Unconfirmed, label: "Unbestätigt" },
        { value: ConfirmationValue.Confirmed, label: "Bestätigt" },
        { value: ConfirmationValue.FalseReport, label: "Falschmeldung" },
      ],
    }),
    sort: sortFilter({
      choices: [
        {
          value: CitizenLogTableSort.CreatedAtDescending,
          label: "Eingereicht am ↓",
        },
        {
          value: CitizenLogTableSort.CreatedAtAscending,
          label: "Eingereicht am ↑",
        },
        {
          value: CitizenLogTableSort.ConfirmedAtDescending,
          label: "Bestätigt am ↓",
        },
        {
          value: CitizenLogTableSort.ConfirmedAtAscending,
          label: "Bestätigt am ↑",
        },
      ],
      defaultValue: CitizenLogTableSort.CreatedAtDescending,
    }),
  },
  { cursorPagination: true },
);

/**
 * How many values one filter may give to a query. The lists come from the
 * URL, thus without a limit anyone could give the database an `IN` of any
 * length.
 */
const MAXIMUM_FILTER_VALUES = 100;

export const limitFilterValues = (values: readonly string[]) =>
  values.slice(0, MAXIMUM_FILTER_VALUES);
