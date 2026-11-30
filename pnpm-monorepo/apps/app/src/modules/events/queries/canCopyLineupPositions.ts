import {
  getApplicationContext,
  getRequestActor,
  throwApplicationErrorForPage,
} from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { canManageAnyEventLineup } from "@sam-monorepo/application";
import { cache } from "react";

/** A copy is useful only for a viewer who can paste it into a lineup */
export const canCopyLineupPositions = cache(
  withTrace("canCopyLineupPositions", async () => {
    try {
      return await canManageAnyEventLineup(
        getApplicationContext(),
        await getRequestActor(),
      );
    } catch (error) {
      return throwApplicationErrorForPage(error);
    }
  }),
);
