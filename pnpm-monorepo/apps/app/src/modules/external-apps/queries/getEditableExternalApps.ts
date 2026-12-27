import { getApplicationContext, getRequestActor } from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import {
  canUseExternalAppAdministration,
  findEditableExternalApp,
  findEditableExternalApps,
} from "@sam-monorepo/application";
import { cache } from "react";

/** All apps for a manager, and the own apps for a team member */
export const getEditableExternalApps = cache(
  withTrace("getEditableExternalApps", async () =>
    findEditableExternalApps(getApplicationContext(), await getRequestActor()),
  ),
);

/** Null also for an app that the actor cannot change */
export const getEditableExternalApp = cache(
  withTrace("getEditableExternalApp", async (id: string) =>
    findEditableExternalApp(
      getApplicationContext(),
      await getRequestActor(),
      id,
    ),
  ),
);

export const canUseMyExternalAppAdministration = cache(
  withTrace("canUseMyExternalAppAdministration", async () =>
    canUseExternalAppAdministration(
      getApplicationContext(),
      await getRequestActor(),
    ),
  ),
);
