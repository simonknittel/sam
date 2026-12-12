import { addDaysToLocalDate, fromDateColumnValue } from "../calendarDate.js";
import { getStartOfLocalDay, ORGANIZATION_TIMEZONE } from "../timeZone.js";

/**
 * The planned end is the last day of the phase (see `toDateColumnValue()`), and
 * the midnight job ends the phase at the start of the next day in the time zone
 * of the organization
 */
export const getPayoutPhaseEnd = (payoutEndsAt: Date): Date =>
  getStartOfLocalDay(
    addDaysToLocalDate(fromDateColumnValue(payoutEndsAt), 1),
    ORGANIZATION_TIMEZONE,
  );
