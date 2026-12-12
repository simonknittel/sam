import { getApplicationContext, getRequestActor } from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { findSettings } from "@sam-monorepo/application";
import {
  getSettingFamilyKey,
  NOTIFICATION_SETTING_TYPES,
  SettingFamily,
} from "@sam-monorepo/domain";
import { cache } from "react";

const WEB_PUSH_SETTING_KEYS = NOTIFICATION_SETTING_TYPES.map((type) =>
  getSettingFamilyKey(SettingFamily.WebPushNotification, type),
);

/** The web push switch of each notification type */
export const getMyNotificationSettings = cache(
  withTrace("getMyNotificationSettings", async () =>
    findSettings(getApplicationContext(), await getRequestActor(), {
      keys: WEB_PUSH_SETTING_KEYS,
      oauth_grant_id: null,
    }),
  ),
);
