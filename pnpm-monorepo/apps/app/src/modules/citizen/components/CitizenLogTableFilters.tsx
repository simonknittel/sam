import { citizenLogTableFilters } from "@/modules/citizen/utils/citizenLogTableFilters";
import { MultiSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/MultiSelectComboboxFilter";
import { SingleSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/SingleSelectComboboxFilter";
import type { FilterChoice } from "@/modules/common/utils/listFilters";

interface Props {
  readonly confirmationChoices: readonly FilterChoice[];
}

export const CitizenLogTableFilters = ({ confirmationChoices }: Props) => {
  const { fields } = citizenLogTableFilters;

  return (
    <>
      {confirmationChoices.length > 0 && (
        <MultiSelectComboboxFilter
          filter={fields.confirmation}
          choices={confirmationChoices}
        />
      )}

      <SingleSelectComboboxFilter filter={fields.sort} />
    </>
  );
};
