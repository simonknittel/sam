import { getRequestActor } from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import type { AppId } from "@sam-monorepo/domain";
import { cache } from "react";
import { INTEGRATED_APPS } from "../INTEGRATED_APPS";
import { resolveNavigationTabs } from "../resolveApps";

/** Runs the gate of the pages, because the layouts call it */
export const getAppNavigationTabs = cache(
  withTrace("getAppNavigationTabs", async (appId: AppId) =>
    resolveNavigationTabs(INTEGRATED_APPS[appId], await getRequestActor()),
  ),
);
