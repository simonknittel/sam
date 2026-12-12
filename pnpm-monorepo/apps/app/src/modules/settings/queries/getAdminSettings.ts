import "server-only";

import { getApplicationContext, getRequestActor } from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { findSettings } from "@sam-monorepo/application";

/** The values of admin settings: their read needs no permission */
export const getAdminSettings = withTrace(
  "getAdminSettings",
  async (keys: readonly string[]) =>
    findSettings(getApplicationContext(), await getRequestActor(), {
      keys: [...keys],
      oauth_grant_id: null,
    }),
);
