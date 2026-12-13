import { SingleSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/SingleSelectComboboxFilter";
import { silcBalanceFilters } from "../utils/silcListFilters";

export const SilcBalancesFilters = () => {
  return <SingleSelectComboboxFilter filter={silcBalanceFilters.fields.sort} />;
};
