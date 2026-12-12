import "server-only";

import { getApplicationContext, getRequestActor } from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { findSettings } from "@sam-monorepo/application";
import {
  getSettingFamilyKey,
  SeasonalEventKey,
  SettingFamily,
} from "@sam-monorepo/domain";
import { cache } from "react";

const SEASONAL_THEME_SETTING_KEYS = Object.values(SeasonalEventKey).map(
  (eventKey) => getSettingFamilyKey(SettingFamily.SeasonalTheme, eventKey),
);

/** The switch of each seasonal event */
export const getMySeasonalThemeSettings = cache(
  withTrace("getMySeasonalThemeSettings", async () =>
    findSettings(getApplicationContext(), await getRequestActor(), {
      keys: SEASONAL_THEME_SETTING_KEYS,
      oauth_grant_id: null,
    }),
  ),
);
