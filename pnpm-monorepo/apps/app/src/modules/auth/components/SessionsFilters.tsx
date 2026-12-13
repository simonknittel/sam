import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { SingleSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/SingleSelectComboboxFilter";
import { sessionListFilters } from "../utils/sessionListFilters";

export const SessionsFilters = () => {
  const { fields } = sessionListFilters;

  return (
    <>
      <RadioFilter filter={fields.status} />

      <SingleSelectComboboxFilter filter={fields.sort} />
    </>
  );
};
