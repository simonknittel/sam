import { getOptionalRequestActor } from "@/modules/application";
import { getPublishedExternalApps } from "@/modules/external-apps/queries/getPublishedExternalApps";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { cache } from "react";
import { resolveCreateEntries, type CreateEntries } from "../resolveApps";

export const getCreateEntries = cache(
  withTrace("getCreateEntries", async (): Promise<CreateEntries> => {
    const actor = await getOptionalRequestActor();
    if (!actor) return { forms: [], links: [] };

    return resolveCreateEntries(actor, await getPublishedExternalApps());
  }),
);
