import "server-only";

import type { SeasonalThemeResolution } from "../utils/types";
import { getSeasonalDateOverride } from "./getSeasonalDateOverride";
import { getSeasonalThemeResolution } from "./getSeasonalThemeResolution";

/**
 * Every surface which draws a seasonal decoration calls this query itself: the
 * resolution is scoped to the request, thus no surface needs a prop or a
 * context.
 */
export const getActiveSeasonalTheme =
  async (): Promise<SeasonalThemeResolution | null> => {
    const [resolution, overrideDate] = await Promise.all([
      getSeasonalThemeResolution(),
      getSeasonalDateOverride(),
    ]);
    if (!resolution) return null;
    if (!resolution.theme.isEnabled && !overrideDate) return null;

    return resolution;
  };
