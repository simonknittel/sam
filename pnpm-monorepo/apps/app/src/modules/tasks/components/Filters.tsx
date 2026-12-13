import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { taskListFilters } from "../utils/taskListFilters";

export const Filters = () => {
  const { fields } = taskListFilters;

  return (
    <>
      <RadioFilter filter={fields.status} />

      <RadioFilter filter={fields.accepted} />

      <RadioFilter filter={fields.managed_by} />
    </>
  );
};
