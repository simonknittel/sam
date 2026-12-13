import { citizenLogTableFilters } from "@/modules/citizen/utils/citizenLogTableFilters";
import { MultiSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/MultiSelectComboboxFilter";
import { getNotesTableFilterChoices } from "../queries/getCitizenLogTableFilterChoices";
import { CitizenLogTableFilters } from "./CitizenLogTableFilters";

export const NotesTableFilters = async () => {
  const choices = await getNotesTableFilterChoices();

  return (
    <>
      {choices.note_type.length > 0 && (
        <MultiSelectComboboxFilter
          filter={citizenLogTableFilters.fields.note_type}
          choices={choices.note_type}
        />
      )}

      {choices.classification_level.length > 0 && (
        <MultiSelectComboboxFilter
          filter={citizenLogTableFilters.fields.classification_level}
          choices={choices.classification_level}
        />
      )}

      <CitizenLogTableFilters confirmationChoices={choices.confirmation} />
    </>
  );
};
