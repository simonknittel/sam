import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { penaltyEntryListFilters } from "../utils/penaltyEntryListFilters";

export const Filters = () => {
  return <RadioFilter filter={penaltyEntryListFilters.fields.status} />;
};
