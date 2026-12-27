import { getOptionalRequestActor } from "@/modules/application";
import { getPublishedExternalApps } from "@/modules/external-apps/queries/getPublishedExternalApps";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { cache } from "react";
import { resolveCommandMenuEntries } from "../resolveApps";

export const getCommandMenuEntries = cache(
  withTrace("getCommandMenuEntries", async () => {
    const actor = await getOptionalRequestActor();
    if (!actor) return [];

    return resolveCommandMenuEntries(actor, await getPublishedExternalApps());
  }),
);
