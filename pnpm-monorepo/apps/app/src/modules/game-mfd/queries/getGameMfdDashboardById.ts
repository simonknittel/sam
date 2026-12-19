import {
  getApplicationContext,
  getRequestActor,
  throwApplicationErrorForPage,
} from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { NotFoundError, readGameMfdDashboard } from "@sam-monorepo/application";
import { cache } from "react";

/**
 * Null when the dashboard does not exist or the viewer cannot see it. The page
 * must not tell the difference: it shows a 404 for both.
 */
export const getGameMfdDashboardById = cache(
  withTrace("getGameMfdDashboardById", async (dashboardId: string) => {
    try {
      return await readGameMfdDashboard(
        getApplicationContext(),
        await getRequestActor(),
        { dashboard_id: dashboardId },
      );
    } catch (error) {
      if (error instanceof NotFoundError) return null;

      return throwApplicationErrorForPage(error);
    }
  }),
);
