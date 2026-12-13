import { DateRangeFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/DateRangeFilter";
import { MultiSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/MultiSelectComboboxFilter";
import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import type { getUploadFilterChoices } from "../queries/getUploadFilterChoices";
import { uploadListFilters } from "../utils/uploadListFilters";

interface Props {
  readonly choices: Awaited<ReturnType<typeof getUploadFilterChoices>>;
}

export const UploadsFilters = ({ choices }: Props) => {
  const { fields } = uploadListFilters;

  return (
    <>
      <TextSearchFilter filter={fields.q} />

      <DateRangeFilter filter={fields.period} />

      <MultiSelectComboboxFilter filter={fields.usage} />

      {choices.createdById.length > 0 && (
        <MultiSelectComboboxFilter
          filter={fields.createdById}
          choices={choices.createdById}
        />
      )}
    </>
  );
};
