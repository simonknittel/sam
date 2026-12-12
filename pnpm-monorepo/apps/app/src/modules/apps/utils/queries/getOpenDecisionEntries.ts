import { getApplicationContext, getRequestActor } from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { cache } from "react";
import { resolveOpenDecisionEntries } from "../resolveApps";

export const getOpenDecisionEntries = cache(
  withTrace("getOpenDecisionEntries", async () =>
    resolveOpenDecisionEntries(
      getApplicationContext(),
      await getRequestActor(),
    ),
  ),
);
