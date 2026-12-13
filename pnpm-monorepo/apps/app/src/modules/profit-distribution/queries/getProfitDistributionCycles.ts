import {
  getApplicationContext,
  getRequestActor,
  throwApplicationErrorForPage,
} from "@/modules/application";
import {
  findProfitDistributionCycleExcerpts,
  ProfitDistributionCycleListStatus,
} from "@sam-monorepo/application";
import { cache } from "react";
import { CycleListStatus } from "../utils/cycleListFilters";

export const getProfitDistributionCycles = cache(
  async (status: CycleListStatus) => {
    try {
      return await findProfitDistributionCycleExcerpts(
        getApplicationContext(),
        await getRequestActor(),
        {
          status:
            status === CycleListStatus.Open
              ? ProfitDistributionCycleListStatus.Open
              : ProfitDistributionCycleListStatus.Completed,
        },
      );
    } catch (error) {
      return throwApplicationErrorForPage(error);
    }
  },
);
