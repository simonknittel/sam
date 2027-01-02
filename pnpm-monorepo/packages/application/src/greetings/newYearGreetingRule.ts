/**
 * The greeting goes out on New Year's Day only. The greeting banner of the app
 * starts one day earlier.
 */
import {
  getLocalDate,
  isSeasonalEventDay,
  ORGANIZATION_TIMEZONE,
  SeasonalEventKey,
} from "@sam-monorepo/domain";
import { hasGreetingInLocalYear } from "./greetingHistory.js";

export interface NewYearGreetingCandidate {
  readonly timezone: string | null;
  readonly newYearGreetingSentAt: Date | null;
}

export const shouldGreetForNewYear = (
  candidate: NewYearGreetingCandidate,
  now: Date,
): boolean => {
  const timezone = candidate.timezone ?? ORGANIZATION_TIMEZONE;
  const today = getLocalDate(now, timezone);

  if (!isSeasonalEventDay(SeasonalEventKey.NewYear, today)) return false;

  return !hasGreetingInLocalYear(
    candidate.newYearGreetingSentAt,
    now,
    timezone,
  );
};
