import "server-only";

import { getApplicationContext, getRequestActor } from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { findSetting, findSettings } from "@sam-monorepo/application";
import type { SettingKey } from "@sam-monorepo/domain";

/** The values of admin settings: their read needs no permission */
export const getAdminSettings = withTrace(
  "getAdminSettings",
  async (keys: readonly string[]) =>
    findSettings(getApplicationContext(), await getRequestActor(), {
      keys: [...keys],
      oauth_grant_id: null,
    }),
);

/** The value of one admin setting, see `getAdminSettings()` */
export const getAdminSetting = async <Key extends SettingKey>(key: Key) =>
  findSetting(getApplicationContext(), await getRequestActor(), { key });
