import { getApplicationContext, getRequestActor } from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { findPublishedExternalApps } from "@sam-monorepo/application";
import { cache } from "react";

/** The tiles, Ctrl+K and the menu "Neu" share one query for each request */
export const getPublishedExternalApps = cache(
  withTrace("getPublishedExternalApps", async () =>
    findPublishedExternalApps(getApplicationContext(), await getRequestActor()),
  ),
);
