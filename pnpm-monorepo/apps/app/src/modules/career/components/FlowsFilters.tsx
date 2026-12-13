import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import { flowListFilters } from "../utils/flowListFilters";

export const FlowsFilters = () => {
  const { fields } = flowListFilters;

  return (
    <>
      <TextSearchFilter filter={fields.q} />

      <RadioFilter filter={fields.status} />
    </>
  );
};
