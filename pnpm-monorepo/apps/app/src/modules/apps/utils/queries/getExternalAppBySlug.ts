import { getRequestActor } from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { cache } from "react";
import { findExternalApp, isAllowedByRule } from "../resolveApps";

/** Null also for an app that the actor may not open */
export const getExternalAppBySlug = cache(
  withTrace("getExternalApp", async (slug: string) => {
    const actor = await getRequestActor();

    const app = findExternalApp(slug);
    if (!app || !(await isAllowedByRule(app.access, actor))) return null;

    return app;
  }),
);
