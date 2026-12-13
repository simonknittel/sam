import { DateRangeFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/DateRangeFilter";
import { MultiSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/MultiSelectComboboxFilter";
import {
  activityListFilters,
  type ActivityFilterChoices,
} from "../utils/activityListFilters";

interface Props {
  readonly choices: ActivityFilterChoices;
}

export const ActivityFiltersSidebar = ({ choices }: Props) => {
  const { fields } = activityListFilters;

  return (
    <>
      <DateRangeFilter filter={fields.period} />

      <MultiSelectComboboxFilter filter={fields.type} choices={choices.type} />

      <MultiSelectComboboxFilter
        filter={fields.actor}
        choices={choices.actor}
      />
    </>
  );
};
