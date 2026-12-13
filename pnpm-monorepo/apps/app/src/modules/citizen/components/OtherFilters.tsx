import {
  getApplicationContext,
  getRequestActor,
  throwApplicationErrorForPage,
} from "@/modules/application";
import { citizenLogTableFilters } from "@/modules/citizen/utils/citizenLogTableFilters";
import { citizenLogTypeTranslations } from "@/modules/citizen/utils/citizenLogTypeTranslations";
import { MultiSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/MultiSelectComboboxFilter";
import { findIdentityLogTableFilterOptions } from "@sam-monorepo/application";
import { CitizenLogTableFilters } from "./CitizenLogTableFilters";

export const OtherFilters = async () => {
  const options = await findIdentityLogTableFilterOptions(
    getApplicationContext(),
    await getRequestActor(),
  ).catch(throwApplicationErrorForPage);

  return (
    <>
      {options.types.length > 0 && (
        <MultiSelectComboboxFilter
          filter={citizenLogTableFilters.fields.type}
          choices={options.types.map((type) => ({
            value: type,
            label: citizenLogTypeTranslations[type],
          }))}
        />
      )}

      <CitizenLogTableFilters confirmationStates={options.confirmationStates} />
    </>
  );
};
