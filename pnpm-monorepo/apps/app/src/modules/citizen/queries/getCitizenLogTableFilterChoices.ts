import {
  getApplicationContext,
  getRequestActor,
  throwApplicationErrorForPage,
} from "@/modules/application";
import { getAllClassificationLevels } from "@/modules/spynet/queries/getAllClassificationLevels";
import { getAllNoteTypes } from "@/modules/spynet/queries/getAllNoteTypes";
import {
  findIdentityLogTableFilterOptions,
  findNoteTableFilterOptions,
} from "@sam-monorepo/application";
import type { ConfirmationStatus } from "@sam-monorepo/database/client";
import { toConfirmationValue } from "@sam-monorepo/domain";
import { cache } from "react";
import { citizenLogTableFilters } from "../utils/citizenLogTableFilters";
import { citizenLogTypeTranslations } from "../utils/citizenLogTypeTranslations";

/** The sidebar offers only the values that the entries of the viewer have */
const toConfirmationChoices = (
  confirmationStates: readonly (ConfirmationStatus | null)[],
) => {
  const confirmationValues = new Set<string>(
    confirmationStates.map(toConfirmationValue),
  );

  return (citizenLogTableFilters.fields.confirmation.choices ?? []).filter(
    (choice) => confirmationValues.has(choice.value),
  );
};

const toChoices = (
  entries: readonly { readonly id: string; readonly name: string }[],
  usedIds: readonly string[],
) => {
  const usedIdSet = new Set(usedIds);

  return entries
    .filter((entry) => usedIdSet.has(entry.id))
    .map((entry) => ({ value: entry.id, label: entry.name }));
};

/** For the sidebar and the table of the notes */
export const getNotesTableFilterChoices = cache(async () => {
  const [options, noteTypes, classificationLevels] = await Promise.all([
    findNoteTableFilterOptions(
      getApplicationContext(),
      await getRequestActor(),
    ),
    getAllNoteTypes(),
    getAllClassificationLevels(),
  ]).catch(throwApplicationErrorForPage);

  return {
    note_type: toChoices(noteTypes, options.noteTypeIds),
    classification_level: toChoices(
      classificationLevels,
      options.classificationLevelIds,
    ),
    confirmation: toConfirmationChoices(options.confirmationStates),
  };
});

/** For the sidebar and the table of the other entries */
export const getOtherTableFilterChoices = cache(async () => {
  const options = await findIdentityLogTableFilterOptions(
    getApplicationContext(),
    await getRequestActor(),
  ).catch(throwApplicationErrorForPage);

  return {
    type: options.types.map((type) => ({
      value: type,
      label: citizenLogTypeTranslations[type],
    })),
    confirmation: toConfirmationChoices(options.confirmationStates),
  };
});
