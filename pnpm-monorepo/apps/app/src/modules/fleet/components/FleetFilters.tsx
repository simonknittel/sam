import { MultiSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/MultiSelectComboboxFilter";
import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { SingleSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/SingleSelectComboboxFilter";
import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import type { Manufacturer } from "@sam-monorepo/database/browser";
import type { VariantTagBadgeItem } from "../queries/shipQuery";
import type {
  orgFleetFilters,
  shipListFilters,
} from "../utils/fleetListFilters";

interface Props {
  readonly fields:
    | typeof shipListFilters.fields
    | typeof orgFleetFilters.fields;
  readonly variantTags: readonly VariantTagBadgeItem[];
  readonly manufacturers: Manufacturer[];
}

export const FleetFilters = ({ fields, variantTags, manufacturers }: Props) => {
  return (
    <>
      <TextSearchFilter filter={fields.q} />

      <RadioFilter filter={fields.flight_ready} />

      <SingleSelectComboboxFilter filter={fields.acquisition_source} />

      {"status" in fields && <RadioFilter filter={fields.status} />}

      <MultiSelectComboboxFilter
        filter={fields.variantTags}
        choices={variantTags.map((tag) => ({
          value: tag.id,
          label: tag.value,
          group: tag.key,
        }))}
      />

      <MultiSelectComboboxFilter
        filter={fields.manufacturerIds}
        choices={manufacturers.map((manufacturer) => ({
          value: manufacturer.id,
          label: manufacturer.name,
        }))}
      />

      <SingleSelectComboboxFilter filter={fields.sort} />
    </>
  );
};
