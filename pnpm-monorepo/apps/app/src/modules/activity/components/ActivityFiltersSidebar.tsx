import { DateRangeFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/DateRangeFilter";
import { MultiSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/MultiSelectComboboxFilter";
import type { FilterChoice } from "@/modules/common/utils/listFilters";
import type { Citizen } from "@sam-monorepo/database/client";
import { getCitizenDisplayName } from "@sam-monorepo/domain";
import { activityListFilters } from "../utils/activityListFilters";

interface Props {
  readonly typeChoices: readonly FilterChoice[];
  readonly actors: readonly Pick<Citizen, "id" | "handle" | "deletedAt">[];
}

export const ActivityFiltersSidebar = ({ typeChoices, actors }: Props) => {
  const { fields } = activityListFilters;

  return (
    <>
      <DateRangeFilter filter={fields.period} />

      <MultiSelectComboboxFilter filter={fields.type} choices={typeChoices} />

      <MultiSelectComboboxFilter
        filter={fields.actor}
        choices={actors.map((actor) => ({
          value: actor.id,
          label: getCitizenDisplayName(actor),
        }))}
      />
    </>
  );
};
