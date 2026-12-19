import {
  getApplicationContext,
  getRequestActor,
  throwApplicationErrorForPage,
} from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { listGameMfdDashboards } from "@sam-monorepo/application";
import { cache } from "react";

/** The dashboards that the viewer can see */
export const getGameMfdDashboards = cache(
  withTrace("getGameMfdDashboards", async () => {
    try {
      return await listGameMfdDashboards(
        getApplicationContext(),
        await getRequestActor(),
      );
    } catch (error) {
      return throwApplicationErrorForPage(error);
    }
  }),
);
