import { SingleSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/SingleSelectComboboxFilter";
import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import { wikiTrashFilters } from "../utils/wikiTrashFilters";

export const WikiTrashFilters = () => {
  const { fields } = wikiTrashFilters;

  return (
    <>
      <TextSearchFilter filter={fields.q} />

      <SingleSelectComboboxFilter filter={fields.sort} />
    </>
  );
};
