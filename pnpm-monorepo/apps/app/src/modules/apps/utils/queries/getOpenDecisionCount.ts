import {
  getApplicationContext,
  getOptionalRequestActor,
} from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import {
  countOpenDecisions,
  type OpenDecisionKind,
} from "@sam-monorepo/application";
import { cache } from "react";

/**
 * One count of each kind for the request: the dots of the apps and the tabs
 * share it
 */
export const getOpenDecisionCount = cache(
  withTrace(
    "getOpenDecisionCount",
    async (kind: OpenDecisionKind): Promise<number> => {
      const actor = await getOptionalRequestActor();
      if (!actor) return 0;

      return countOpenDecisions(getApplicationContext(), actor, kind);
    },
  ),
);
