import { EmptyState } from "@/modules/common/components/EmptyState";
import { Tile } from "@/modules/common/components/Tile";
import clsx from "clsx";
import { type SearchParams } from "nuqs/server";
import { getProfitDistributionCycles } from "../queries/getProfitDistributionCycles";
import { cycleListFilters } from "../utils/cycleListFilters";
import { ProfitDistributionCycleExcerpt } from "./ProfitDistributionCycleExcerpt";

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const ProfitDistributionCycleExcerptList = async ({
  className,
  searchParams,
}: Props) => {
  const filters = await cycleListFilters.load(searchParams);

  const profitDistributionCycles = await getProfitDistributionCycles(
    filters.status,
  );

  return (
    <div className={clsx("flex flex-col gap-0.5", className)}>
      {profitDistributionCycles.length > 0 ? (
        profitDistributionCycles.map((cycleData) => (
          <ProfitDistributionCycleExcerpt
            key={cycleData.cycle.id}
            cycleData={cycleData}
          />
        ))
      ) : (
        <Tile>
          <EmptyState
            activeFilters={cycleListFilters.getActiveFilters(filters)}
            filteredMessage="Keine SINcome-Zeiträume für diese Filter."
          >
            Keine SINcome-Zeiträume gefunden
          </EmptyState>
        </Tile>
      )}
    </div>
  );
};
