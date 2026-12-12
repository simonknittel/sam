import { getOptionalRequestActor } from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { cache } from "react";
import { resolveAppLinks } from "../resolveApps";

export const getAppLinks = cache(
  withTrace("getAppLinks", async () => {
    const actor = await getOptionalRequestActor();
    if (!actor) return null;

    return resolveAppLinks(actor);
  }),
);
