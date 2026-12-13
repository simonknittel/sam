import { getExpiredWhere, NotificationKind } from "@sam-monorepo/domain";
import { REMINDER_CATCH_UP_MILLISECONDS } from "../reminders/reminderTiming.js";
import { ReminderKey, type ScheduledReminder } from "../reminders/reminders.js";

/** Due after the expiry (`isExpired()`) for the catch-up time */
export const penaltyEntryExpiryReminder: ScheduledReminder = {
  key: ReminderKey.PenaltyEntryExpiry,
  findDue: async (context, now) => {
    const penaltyEntries = await context.prisma.penaltyEntry.findMany({
      where: {
        AND: [
          getExpiredWhere(now),
          {
            expiresAt: {
              gt: new Date(now.getTime() - REMINDER_CATCH_UP_MILLISECONDS),
            },
          },
        ],
        deletedAt: null,
      },
      select: {
        id: true,
        expiresAt: true,
      },
    });

    return penaltyEntries.flatMap(({ id, expiresAt }) =>
      expiresAt
        ? [
            {
              source: { penaltyEntryId: id },
              occurrenceKey: expiresAt.toISOString(),
              notification: {
                type: NotificationKind.PenaltyEntryExpired,
                payload: { penaltyEntryId: id },
              },
            },
          ]
        : [],
    );
  },
};
