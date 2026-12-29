import {
  getRequestApiClient,
  throwApplicationErrorForPage,
} from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { listOwnOpenTasksRoute } from "@sam-monorepo/api-contract/routes";
import { cache } from "react";

export const getMyAssignedTasks = cache(
  withTrace("getMyAssignedTasks", async () => {
    const api = await getRequestApiClient();

    try {
      const { tasks } = await api.request(listOwnOpenTasksRoute, {});

      return tasks;
    } catch (error) {
      return throwApplicationErrorForPage(error);
    }
  }),
);
