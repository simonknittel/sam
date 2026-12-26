import type { ApplicationContext } from "../context.js";
import { eventMorningReminder } from "../events/eventMorningReminder.js";
import { eventStartingReminder } from "../events/eventStartingReminder.js";
import { penaltyEntryExpiryReminder } from "../penaltyPoints/penaltyEntryExpiryReminder.js";
import { sincomePayoutReminder } from "../profitDistribution/sincomePayoutReminder.js";
import { taskDeadlineReminder } from "../tasks/taskDeadlineReminder.js";
import { withSpan } from "../withSpan.js";
import {
  sendReminders,
  type ScheduledReminder,
  type SendRemindersOutput,
} from "./reminders.js";

/**
 * The reminders of the frequent automations, each as its own job. The fleet
 * update reminder is not here: the app sends it on the first visit of the
 * day (`sendDueFleetUpdateReminder()`). To add a reminder, see "How to add a
 * reminder" in `docs/architecture/notifications.md`.
 */
export const SCHEDULED_REMINDERS: readonly ScheduledReminder[] = [
  eventStartingReminder,
  eventMorningReminder,
  sincomePayoutReminder,
  penaltyEntryExpiryReminder,
  taskDeadlineReminder,
];

export const sendDueReminders = (
  context: ApplicationContext,
  reminder: ScheduledReminder,
): Promise<SendRemindersOutput> =>
  withSpan(context, "sendDueReminders", async (span) => {
    span.setAttribute("reminder.key", reminder.key);

    return sendReminders(
      context,
      reminder.key,
      await reminder.findDue(context, context.now()),
    );
  });
