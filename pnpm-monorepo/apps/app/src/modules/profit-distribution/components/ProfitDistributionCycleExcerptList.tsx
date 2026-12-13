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
  const { status } = await cycleListFilters.load(searchParams);

  const profitDistributionCycles = await getProfitDistributionCycles(status);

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
        <div className="rounded-primary bg-secondary p-4 text-center">
          <p>Keine SINcome-Zeiträume gefunden</p>
        </div>
      )}
    </div>
  );
};
