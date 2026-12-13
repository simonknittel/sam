import { DateRangeFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/DateRangeFilter";
import { MultiSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/MultiSelectComboboxFilter";
import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import type { AuditEventCreator } from "@sam-monorepo/application";
import { systemLogFilters } from "../utils/systemLogFilters";

interface Props {
  readonly creators: AuditEventCreator[];
}

export const SystemLogFilters = ({ creators }: Props) => {
  const { fields } = systemLogFilters;

  return (
    <>
      <DateRangeFilter filter={fields.period} />

      <RadioFilter filter={fields.volume} />

      <RadioFilter filter={fields.origin} />

      <RadioFilter filter={fields.access} />

      <MultiSelectComboboxFilter filter={fields.type} />

      <MultiSelectComboboxFilter
        filter={fields.createdById}
        choices={creators.map((creator) => ({
          value: creator.id,
          label: creator.name ?? creator.id,
        }))}
      />
    </>
  );
};
