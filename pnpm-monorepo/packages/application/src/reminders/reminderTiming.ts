import {
  FREQUENT_AUTOMATIONS_INTERVAL_MINUTES,
  ORGANIZATION_TIMEZONE,
  toLocalDateKey,
  wallTimeToInstant,
  type LocalDate,
} from "@sam-monorepo/domain";

const MILLISECONDS_PER_MINUTE = 60 * 1000;

export const FREQUENT_AUTOMATIONS_INTERVAL_MILLISECONDS =
  FREQUENT_AUTOMATIONS_INTERVAL_MINUTES * MILLISECONDS_PER_MINUTE;

/**
 * A run of the frequent automations starts up to this time after the
 * scheduled time. A reminder that must go out before a date (the start of an
 * event) is due this time earlier, thus two runs with different delays leave
 * no gap.
 */
export const RUN_DELAY_TOLERANCE_MILLISECONDS = MILLISECONDS_PER_MINUTE;

/**
 * A reminder stays due for this time after its reminder time. Thus the runs
 * of this time try again after a failed run or a failed trigger (the sent
 * reminders make sure that it goes out once). After this time, the reminder
 * is too late, and it does not go out: as before the sent reminders, an item
 * that gets a date after its reminder time gets no reminder.
 */
export const REMINDER_CATCH_UP_MILLISECONDS = 60 * MILLISECONDS_PER_MINUTE;

export interface ReminderTimeRange {
  readonly gt: Date;
  readonly lte: Date;
}

/**
 * The dates of the items whose reminder time (the date minus the lead time)
 * is in the catch-up time before now
 */
export const getDueDateRange = (
  now: Date,
  leadMilliseconds: number,
): ReminderTimeRange => {
  const latestDate = now.getTime() + leadMilliseconds;

  return {
    gt: new Date(latestDate - REMINDER_CATCH_UP_MILLISECONDS),
    lte: new Date(latestDate),
  };
};

export const isInCatchUpTime = (reminderTime: Date, now: Date): boolean => {
  const millisecondsSinceReminderTime = now.getTime() - reminderTime.getTime();

  return (
    millisecondsSinceReminderTime >= 0 &&
    millisecondsSinceReminderTime < REMINDER_CATCH_UP_MILLISECONDS
  );
};

/**
 * The instant of a wall time ("HH:mm") on a calendar date in the time zone
 * of the organization
 */
export const getOrganizationInstant = (
  date: LocalDate,
  wallTime: string,
): Date =>
  wallTimeToInstant(
    `${toLocalDateKey(date)}T${wallTime}`,
    ORGANIZATION_TIMEZONE,
  );
