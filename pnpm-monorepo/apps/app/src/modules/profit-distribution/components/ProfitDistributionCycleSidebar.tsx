import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { cycleListFilters } from "../utils/cycleListFilters";

export const ProfitDistributionCycleSidebar = () => {
  return (
    <>
      <RadioFilter filter={cycleListFilters.fields.status} />

      <div className="corners-secondary bg-secondary p-2">
        <p className="text-sm text-neutral-500">Sortierung</p>

        <p className="text-sm">Ende der Sammelphase (absteigend)</p>
      </div>
    </>
  );
};
