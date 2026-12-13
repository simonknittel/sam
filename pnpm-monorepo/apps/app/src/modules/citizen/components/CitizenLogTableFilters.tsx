import { citizenLogTableFilters } from "@/modules/citizen/utils/citizenLogTableFilters";
import { MultiSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/MultiSelectComboboxFilter";
import { SingleSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/SingleSelectComboboxFilter";
import type { ConfirmationStatus } from "@sam-monorepo/database/client";
import { toConfirmationValue } from "@sam-monorepo/domain";

interface Props {
  readonly confirmationStates: readonly (ConfirmationStatus | null)[];
}

export const CitizenLogTableFilters = ({ confirmationStates }: Props) => {
  const { fields } = citizenLogTableFilters;

  const confirmationValues = new Set<string>(
    confirmationStates.map(toConfirmationValue),
  );
  const confirmationChoices = (fields.confirmation.choices ?? []).filter(
    (choice) => confirmationValues.has(choice.value),
  );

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
