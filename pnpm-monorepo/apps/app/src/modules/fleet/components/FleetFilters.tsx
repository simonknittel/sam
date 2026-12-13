import { MultiSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/MultiSelectComboboxFilter";
import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { SingleSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/SingleSelectComboboxFilter";
import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import type { FleetFilterChoices } from "../queries/getFleetFilterChoices";
import type {
  orgFleetFilters,
  shipListFilters,
} from "../utils/fleetListFilters";

interface Props {
  readonly fields:
    typeof shipListFilters.fields | typeof orgFleetFilters.fields;
  readonly choices: FleetFilterChoices;
}

export const FleetFilters = ({ fields, choices }: Props) => {
  return (
    <>
      <TextSearchFilter filter={fields.q} />

      <RadioFilter filter={fields.flight_ready} />

      <SingleSelectComboboxFilter filter={fields.acquisition_source} />

      {"status" in fields && <RadioFilter filter={fields.status} />}

      <MultiSelectComboboxFilter
        filter={fields.variantTags}
        choices={choices.variantTags}
      />

      <MultiSelectComboboxFilter
        filter={fields.manufacturerIds}
        choices={choices.manufacturerIds}
      />

      <SingleSelectComboboxFilter filter={fields.sort} />
    </>
  );
};
