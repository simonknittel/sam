import { NotificationKind } from "@sam-monorepo/domain";
import { getDueDateRange } from "../reminders/reminderTiming.js";
import {
  isSent,
  ReminderKey,
  selectSentReminders,
  type ScheduledReminder,
} from "../reminders/reminders.js";
import { getOpenTasksWhere } from "./taskWhere.js";

const REMINDER_HOURS_BEFORE_EXPIRY = 24;

const MILLISECONDS_PER_HOUR = 60 * 60 * 1000;

/** Only the assignees get the reminder */
export const taskDeadlineReminder: ScheduledReminder = {
  key: ReminderKey.TaskDeadline,
  findDue: async (context, now) => {
    const tasks = await context.prisma.task.findMany({
      where: {
        AND: [
          getOpenTasksWhere(now),
          {
            expiresAt: getDueDateRange(
              now,
              REMINDER_HOURS_BEFORE_EXPIRY * MILLISECONDS_PER_HOUR,
            ),
            assignments: { some: {} },
          },
        ],
      },
      select: {
        id: true,
        expiresAt: true,
        sentReminders: selectSentReminders(ReminderKey.TaskDeadline),
      },
    });

    return tasks.flatMap(({ id, expiresAt, sentReminders }) => {
      if (!expiresAt) return [];

      const occurrenceKey = expiresAt.toISOString();
      if (isSent(occurrenceKey, sentReminders)) return [];

      return [
        {
          source: { taskId: id },
          occurrenceKey,
          notification: {
            type: NotificationKind.TaskDeadlineReminder,
            payload: { taskId: id },
          },
        },
      ];
    });
  },
};
