import { NotificationKind } from "@sam-monorepo/domain";
import { getDueDateRange } from "../reminders/reminderTiming.js";
import { ReminderKey, type ScheduledReminder } from "../reminders/reminders.js";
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
      },
    });

    return tasks.flatMap(({ id, expiresAt }) =>
      expiresAt
        ? [
            {
              source: { taskId: id },
              occurrenceKey: expiresAt.toISOString(),
              notification: {
                type: NotificationKind.TaskDeadlineReminder,
                payload: { taskId: id },
              },
            },
          ]
        : [],
    );
  },
};
