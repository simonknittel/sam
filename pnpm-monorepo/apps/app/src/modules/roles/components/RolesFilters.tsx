import { MultiSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/MultiSelectComboboxFilter";
import { SingleSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/SingleSelectComboboxFilter";
import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import type { getRoleListFilterChoices } from "../queries/getRoleListFilterChoices";
import { roleListFilters } from "../utils/roleListFilters";

interface Props {
  readonly choices: Awaited<ReturnType<typeof getRoleListFilterChoices>>;
}

export const RolesFilters = ({ choices }: Props) => {
  const { fields } = roleListFilters;

  return (
    <>
      <TextSearchFilter filter={fields.q} />

      <SingleSelectComboboxFilter filter={fields.filter} />

      <MultiSelectComboboxFilter filter={fields.tags} choices={choices.tags} />

      <SingleSelectComboboxFilter filter={fields.sort} />
    </>
  );
};
