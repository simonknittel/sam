import { DateRangeFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/DateRangeFilter";
import { MultiSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/MultiSelectComboboxFilter";
import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import type { getSystemLogFilterChoices } from "../queries/getSystemLogFilterChoices";
import { systemLogFilters } from "../utils/systemLogFilters";

interface Props {
  readonly choices: Awaited<ReturnType<typeof getSystemLogFilterChoices>>;
}

export const SystemLogFilters = ({ choices }: Props) => {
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
        choices={choices.createdById}
      />
    </>
  );
};
