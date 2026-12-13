import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { shipChangeListFilters } from "../utils/shipChangeListFilters";

export const ShipChangesFilters = () => {
  return <RadioFilter filter={shipChangeListFilters.fields.changeType} />;
};
