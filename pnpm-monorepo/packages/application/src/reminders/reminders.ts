import type { ApplicationContext, Notification } from "../context.js";
import { triggerNotificationsAfterSave } from "../notifications.js";

/** The value of `SentReminder.reminderKey`. Never change a value. */
export enum ReminderKey {
  TaskDeadline = "task_deadline",
  PenaltyEntryExpiry = "penalty_entry_expiry",
  EventStarting = "event_starting",
  EventMorning = "event_morning",
  SincomePayout = "sincome_payout",
  FleetUpdate = "fleet_update",
}

/** The source column of a sent reminder */
export type SentReminderSource =
  | { readonly taskId: string }
  | { readonly penaltyEntryId: string }
  | { readonly eventId: string }
  | { readonly profitDistributionCycleId: string }
  | { readonly citizenId: string };

export interface DueReminder {
  readonly source: SentReminderSource;
  /**
   * The date of the source that the reminder is for: `toISOString()` of a
   * date and time, or the key of a calendar day (`toLocalDateKey()`). The
   * migration of the sent reminders writes the same values.
   */
  readonly occurrenceKey: string;
  readonly notification: Notification;
}

/** A reminder of the frequent automations */
export interface ScheduledReminder {
  readonly key: ReminderKey;
  /**
   * The reminders whose time is in the catch-up time, also the sent ones:
   * `sendReminders()` skips them
   */
  findDue(context: ApplicationContext, now: Date): Promise<DueReminder[]>;
}

export interface SendRemindersOutput {
  readonly sentReminderCount: number;
  /** The next runs of the catch-up time try them again */
  readonly failedReminderCount: number;
}

enum SendResult {
  Sent = "sent",
  Failed = "failed",
  AlreadySent = "already_sent",
}

/**
 * The row of the sent reminder comes before the trigger: the unique indexes
 * give the row to only one run, which triggers the reminder. A failed trigger
 * deletes the row, thus a later run tries again.
 */
const sendReminder = async (
  context: ApplicationContext,
  reminderKey: ReminderKey,
  { source, occurrenceKey, notification }: DueReminder,
): Promise<SendResult> => {
  const [row] = await context.prisma.sentReminder.createManyAndReturn({
    data: [{ reminderKey, occurrenceKey, ...source }],
    skipDuplicates: true,
    select: { id: true },
  });
  if (!row) return SendResult.AlreadySent;

  if (await triggerNotificationsAfterSave(context, [notification]))
    return SendResult.Sent;

  await context.prisma.sentReminder.deleteMany({ where: { id: row.id } });
  return SendResult.Failed;
};

export const sendReminders = async (
  context: ApplicationContext,
  reminderKey: ReminderKey,
  dueReminders: readonly DueReminder[],
): Promise<SendRemindersOutput> => {
  const results = await Promise.all(
    dueReminders.map((dueReminder) =>
      sendReminder(context, reminderKey, dueReminder),
    ),
  );

  return {
    sentReminderCount: results.filter((result) => result === SendResult.Sent)
      .length,
    failedReminderCount: results.filter(
      (result) => result === SendResult.Failed,
    ).length,
  };
};
