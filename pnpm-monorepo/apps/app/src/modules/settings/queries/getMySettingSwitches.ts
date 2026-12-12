import "server-only";

import { getApplicationContext, getRequestActor } from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { findSettings } from "@sam-monorepo/application";
import { getSettingFamilyKeys, type SettingFamily } from "@sam-monorepo/domain";
import { cache } from "react";

/** The switch of each member of a family of personal switches */
export const getMySettingSwitches = cache(
  withTrace("getMySettingSwitches", async (family: SettingFamily) =>
    findSettings(getApplicationContext(), await getRequestActor(), {
      keys: getSettingFamilyKeys(family),
      oauth_grant_id: null,
    }),
  ),
);
