import {
  addDaysToLocalDate,
  getLocalDate,
  NotificationKind,
  ORGANIZATION_TIMEZONE,
  toLocalDateKey,
} from "@sam-monorepo/domain";
import {
  getOrganizationInstant,
  isInCatchUpTime,
} from "../reminders/reminderTiming.js";
import {
  isSent,
  ReminderKey,
  selectSentReminders,
  type ScheduledReminder,
} from "../reminders/reminders.js";

/**
 * The wall time ("HH:mm") of the reminders in the time zone of the
 * organization. The reminders of a day are for the events that start from
 * this wall time of the day until this wall time of the next day (not
 * included). Thus each start time belongs to exactly one day, and no event of
 * the day starts before its reminder. A reminder of the catch-up time is only
 * for the events that did not start yet.
 */
const REMINDER_WALL_TIME = "07:30";

export const eventMorningReminder: ScheduledReminder = {
  key: ReminderKey.EventMorning,
  findDue: async (context, now) => {
    const today = getLocalDate(now, ORGANIZATION_TIMEZONE);
    if (
      !isInCatchUpTime(getOrganizationInstant(today, REMINDER_WALL_TIME), now)
    )
      return [];

    const events = await context.prisma.event.findMany({
      where: {
        startTime: {
          gte: now,
          lt: getOrganizationInstant(
            addDaysToLocalDate(today, 1),
            REMINDER_WALL_TIME,
          ),
        },
        deletedAt: null,
        participants: { some: { cancelledAt: null } },
      },
      select: {
        id: true,
        sentReminders: selectSentReminders(ReminderKey.EventMorning),
      },
    });
    const occurrenceKey = toLocalDateKey(today);

    return events.flatMap(({ id, sentReminders }) => {
      if (isSent(occurrenceKey, sentReminders)) return [];

      return [
        {
          source: { eventId: id },
          occurrenceKey,
          notification: {
            type: NotificationKind.EventMorningReminder,
            payload: { eventId: id },
          },
        },
      ];
    });
  },
};
