import {
  getApplicationContext,
  getOptionalRequestActor,
} from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { countNewItemsBySubject } from "@sam-monorepo/application";
import { cache } from "react";
import { resolveAppDotBadgeCounts } from "../resolveApps";
import { getOpenDecisionCount } from "./getOpenDecisionCount";

export const getAppDotBadgeCounts = cache(
  withTrace(
    "getAppDotBadgeCounts",
    async (): Promise<Record<string, number>> => {
      const actor = await getOptionalRequestActor();
      if (!actor) return {};

      return resolveAppDotBadgeCounts(
        await countNewItemsBySubject(getApplicationContext(), actor),
        getOpenDecisionCount,
      );
    },
  ),
);
