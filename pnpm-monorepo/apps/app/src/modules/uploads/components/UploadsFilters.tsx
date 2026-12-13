import { DateRangeFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/DateRangeFilter";
import { MultiSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/MultiSelectComboboxFilter";
import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import { uploadListFilters } from "../utils/uploadListFilters";

interface Author {
  readonly id: string;
  readonly handle: string | null;
}

interface Props {
  /** Empty without `upload;manage`, which hides the author filter. */
  readonly authors: readonly Author[];
}

export const UploadsFilters = ({ authors }: Props) => {
  const { fields } = uploadListFilters;

  return (
    <>
      <TextSearchFilter filter={fields.q} />

      <DateRangeFilter filter={fields.period} />

      <MultiSelectComboboxFilter filter={fields.usage} />

      {authors.length > 0 && (
        <MultiSelectComboboxFilter
          filter={fields.createdById}
          choices={authors.map((author) => ({
            value: author.id,
            label: author.handle || author.id,
          }))}
        />
      )}
    </>
  );
};
