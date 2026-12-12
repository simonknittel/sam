import { getOptionalRequestActor } from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { cache } from "react";
import { resolveCreateEntries, type CreateEntries } from "../resolveApps";

export const getCreateEntries = cache(
  withTrace("getCreateEntries", async (): Promise<CreateEntries> => {
    const actor = await getOptionalRequestActor();
    if (!actor) return { forms: [], links: [] };

    return resolveCreateEntries(actor);
  }),
);
