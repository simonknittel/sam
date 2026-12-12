import {
  getApplicationContext,
  getOptionalRequestActor,
} from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import {
  loadOpenDecisions,
  NO_OPEN_DECISIONS,
  type OpenDecisionKind,
  type OpenDecisions,
} from "@sam-monorepo/application";
import { cache } from "react";

/**
 * One load of each kind for the request: the dots of the apps, the tabs and
 * the dashboard tile share it
 */
export const getOpenDecisions = cache(
  withTrace(
    "getOpenDecisions",
    async (kind: OpenDecisionKind): Promise<OpenDecisions> => {
      const actor = await getOptionalRequestActor();
      if (!actor) return NO_OPEN_DECISIONS;

      return loadOpenDecisions(getApplicationContext(), actor, kind);
    },
  ),
);
