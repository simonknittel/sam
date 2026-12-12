import { withTrace } from "@/modules/tracing/utils/withTrace";
import { cache } from "react";
import { resolveOpenDecisionEntries } from "../resolveApps";
import { getOpenDecisions } from "./getOpenDecisions";

export const getOpenDecisionEntries = cache(
  withTrace("getOpenDecisionEntries", () =>
    resolveOpenDecisionEntries(getOpenDecisions),
  ),
);
