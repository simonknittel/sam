import { NotificationKind } from "@sam-monorepo/domain";
import {
  FREQUENT_AUTOMATIONS_INTERVAL_MILLISECONDS,
  RUN_DELAY_TOLERANCE_MILLISECONDS,
} from "../reminders/reminderTiming.js";
import {
  isSent,
  ReminderKey,
  selectSentReminders,
  type ScheduledReminder,
} from "../reminders/reminders.js";

/**
 * The text says that the event begins in one run interval, thus the reminder
 * is due one run interval (and the tolerance of a late run) before the start,
 * and it has no catch-up time after the start
 */
export const eventStartingReminder: ScheduledReminder = {
  key: ReminderKey.EventStarting,
  findDue: async (context, now) => {
    const events = await context.prisma.event.findMany({
      where: {
        startTime: {
          gte: now,
          lte: new Date(
            now.getTime() +
              FREQUENT_AUTOMATIONS_INTERVAL_MILLISECONDS +
              RUN_DELAY_TOLERANCE_MILLISECONDS,
          ),
        },
        deletedAt: null,
      },
      select: {
        id: true,
        startTime: true,
        sentReminders: selectSentReminders(ReminderKey.EventStarting),
      },
    });

    return events.flatMap(({ id, startTime, sentReminders }) => {
      const occurrenceKey = startTime.toISOString();
      if (isSent(occurrenceKey, sentReminders)) return [];

      return [
        {
          source: { eventId: id },
          occurrenceKey,
          notification: {
            type: NotificationKind.EventStarting,
            payload: { eventId: id },
          },
        },
      ];
    });
  },
};
