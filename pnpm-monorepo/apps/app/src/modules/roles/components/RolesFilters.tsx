import { MultiSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/MultiSelectComboboxFilter";
import { SingleSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/SingleSelectComboboxFilter";
import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import type { ManagedRoleTag } from "@sam-monorepo/application";
import { roleListFilters } from "../utils/roleListFilters";

interface Props {
  readonly tags: readonly Pick<ManagedRoleTag, "id" | "name">[];
}

export const RolesFilters = ({ tags }: Props) => {
  const { fields } = roleListFilters;

  return (
    <>
      <TextSearchFilter filter={fields.q} />

      <SingleSelectComboboxFilter filter={fields.filter} />

      <MultiSelectComboboxFilter
        filter={fields.tags}
        choices={tags.map((tag) => ({ value: tag.id, label: tag.name }))}
      />

      <SingleSelectComboboxFilter filter={fields.sort} />
    </>
  );
};
