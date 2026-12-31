import "server-only";

import {
  isSeasonalEventDay,
  type LocalDate,
  type SeasonalEventKey,
} from "@sam-monorepo/domain";
import { SEASONAL_THEMES } from "./SEASONAL_THEMES";

/** The title and the wordings of a greeting day, for example of New Year's Eve */
export const getSeasonalDayTexts = (
  event: SeasonalEventKey,
  localDate: LocalDate,
) => {
  const theme = SEASONAL_THEMES[event];
  if (isSeasonalEventDay(event, localDate)) return theme;

  return theme.eve ?? theme;
};
