import { getApplicationContext, getRequestActor } from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { findExternalAppBySlug } from "@sam-monorepo/application";
import { cache } from "react";

/** Null also for an app that the actor may not open */
export const getExternalAppBySlug = cache(
  withTrace("getExternalAppBySlug", async (slug: string) =>
    findExternalAppBySlug(
      getApplicationContext(),
      await getRequestActor(),
      slug,
    ),
  ),
);
