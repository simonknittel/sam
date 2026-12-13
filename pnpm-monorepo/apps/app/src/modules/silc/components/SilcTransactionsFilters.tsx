import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { silcTransactionFilters } from "../utils/silcListFilters";

export const SilcTransactionsFilters = () => {
  return <RadioFilter filter={silcTransactionFilters.fields.status} />;
};
