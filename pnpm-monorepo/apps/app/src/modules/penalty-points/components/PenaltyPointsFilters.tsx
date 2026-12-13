import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { citizenPenaltyEntryFilters } from "../utils/penaltyEntryListFilters";

export const PenaltyPointsFilters = () => {
  return <RadioFilter filter={citizenPenaltyEntryFilters.fields.status} />;
};
