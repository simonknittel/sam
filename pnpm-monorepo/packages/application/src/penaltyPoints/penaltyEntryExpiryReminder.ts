import { NotificationKind } from "@sam-monorepo/domain";
import { REMINDER_CATCH_UP_MILLISECONDS } from "../reminders/reminderTiming.js";
import {
  isSent,
  ReminderKey,
  selectSentReminders,
  type ScheduledReminder,
} from "../reminders/reminders.js";

/**
 * An entry still counts at the time of its expiry (see
 * `buildActivePenaltyEntryWhere()`), thus it is due only after this time
 */
export const penaltyEntryExpiryReminder: ScheduledReminder = {
  key: ReminderKey.PenaltyEntryExpiry,
  findDue: async (context, now) => {
    const penaltyEntries = await context.prisma.penaltyEntry.findMany({
      where: {
        expiresAt: {
          gt: new Date(now.getTime() - REMINDER_CATCH_UP_MILLISECONDS),
          lt: now,
        },
        deletedAt: null,
      },
      select: {
        id: true,
        expiresAt: true,
        sentReminders: selectSentReminders(ReminderKey.PenaltyEntryExpiry),
      },
    });

    return penaltyEntries.flatMap(({ id, expiresAt, sentReminders }) => {
      if (!expiresAt) return [];

      const occurrenceKey = expiresAt.toISOString();
      if (isSent(occurrenceKey, sentReminders)) return [];

      return [
        {
          source: { penaltyEntryId: id },
          occurrenceKey,
          notification: {
            type: NotificationKind.PenaltyEntryExpired,
            payload: { penaltyEntryId: id },
          },
        },
      ];
    });
  },
};
