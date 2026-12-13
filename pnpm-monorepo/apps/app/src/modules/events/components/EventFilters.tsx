import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { eventListFilters } from "../utils/eventListFilters";

export const EventFilters = () => {
  const { fields } = eventListFilters;

  return (
    <>
      <RadioFilter filter={fields.status} />

      <RadioFilter filter={fields.participating} />

      <RadioFilter filter={fields.type} />
    </>
  );
};
