import {
  getApplicationContext,
  getRequestActor,
  throwApplicationErrorForPage,
} from "@/modules/application";
import { citizenLogTableFilters } from "@/modules/citizen/utils/citizenLogTableFilters";
import { MultiSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/MultiSelectComboboxFilter";
import { getAllClassificationLevels } from "@/modules/spynet/queries/getAllClassificationLevels";
import { getAllNoteTypes } from "@/modules/spynet/queries/getAllNoteTypes";
import { findNoteTableFilterOptions } from "@sam-monorepo/application";
import { CitizenLogTableFilters } from "./CitizenLogTableFilters";

const toItems = (
  entries: readonly { readonly id: string; readonly name: string }[],
  visibleIds: readonly string[],
) => {
  const visibleIdSet = new Set(visibleIds);

  return entries
    .filter((entry) => visibleIdSet.has(entry.id))
    .map((entry) => ({ value: entry.id, label: entry.name }));
};

export const NotesTableFilters = async () => {
  const [options, noteTypes, classificationLevels] = await Promise.all([
    findNoteTableFilterOptions(
      getApplicationContext(),
      await getRequestActor(),
    ),
    getAllNoteTypes(),
    getAllClassificationLevels(),
  ]).catch(throwApplicationErrorForPage);

  const noteTypeItems = toItems(noteTypes, options.noteTypeIds);
  const classificationLevelItems = toItems(
    classificationLevels,
    options.classificationLevelIds,
  );

  return (
    <>
      {noteTypeItems.length > 0 && (
        <MultiSelectComboboxFilter
          filter={citizenLogTableFilters.fields.note_type}
          choices={noteTypeItems}
        />
      )}

      {classificationLevelItems.length > 0 && (
        <MultiSelectComboboxFilter
          filter={citizenLogTableFilters.fields.classification_level}
          choices={classificationLevelItems}
        />
      )}

      <CitizenLogTableFilters confirmationStates={options.confirmationStates} />
    </>
  );
};
