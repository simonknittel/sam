import { citizenLogTableFilters } from "@/modules/citizen/utils/citizenLogTableFilters";
import { MultiSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/MultiSelectComboboxFilter";
import { getOtherTableFilterChoices } from "../queries/getCitizenLogTableFilterChoices";
import { CitizenLogTableFilters } from "./CitizenLogTableFilters";

export const OtherFilters = async () => {
  const choices = await getOtherTableFilterChoices();

  return (
    <>
      {choices.type.length > 0 && (
        <MultiSelectComboboxFilter
          filter={citizenLogTableFilters.fields.type}
          choices={choices.type}
        />
      )}

      <CitizenLogTableFilters confirmationChoices={choices.confirmation} />
    </>
  );
};
