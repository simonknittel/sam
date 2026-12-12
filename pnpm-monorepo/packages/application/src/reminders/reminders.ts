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
  /** The due reminders without a sent reminder */
  findDue(context: ApplicationContext, now: Date): Promise<DueReminder[]>;
}

/** The sent occurrences of a source, for `isSent()` */
export const selectSentReminders = (reminderKey: ReminderKey) => ({
  where: { reminderKey },
  select: { occurrenceKey: true },
});

export const isSent = (
  occurrenceKey: string,
  sentReminders: readonly { readonly occurrenceKey: string }[],
): boolean =>
  sentReminders.some(
    (sentReminder) => sentReminder.occurrenceKey === occurrenceKey,
  );

const SOURCE_COLUMNS = [
  "taskId",
  "penaltyEntryId",
  "eventId",
  "profitDistributionCycleId",
  "citizenId",
] as const;

type SourceColumns = Partial<
  Record<(typeof SOURCE_COLUMNS)[number], string | null>
>;

const getIdentity = (source: SourceColumns, occurrenceKey: string) =>
  JSON.stringify([
    SOURCE_COLUMNS.map((column) => source[column] ?? null),
    occurrenceKey,
  ]);

export interface SendRemindersOutput {
  readonly dueReminderCount: number;
  readonly sentReminderCount: number;
  /** The next runs of the catch-up time try them again */
  readonly failedReminderCount: number;
}

/**
 * Writes a sent reminder for each due reminder, and then triggers the
 * reminders with a new row. A due reminder without a new row has the row of
 * a parallel run, which sends it. Each reminder has its own trigger: a failed
 * trigger deletes only its own row.
 */
export const sendReminders = async (
  context: ApplicationContext,
  reminderKey: ReminderKey,
  dueReminders: readonly DueReminder[],
): Promise<SendRemindersOutput> => {
  if (dueReminders.length <= 0)
    return {
      dueReminderCount: 0,
      sentReminderCount: 0,
      failedReminderCount: 0,
    };

  const rows = await context.prisma.sentReminder.createManyAndReturn({
    data: dueReminders.map(({ source, occurrenceKey }) => ({
      reminderKey,
      occurrenceKey,
      ...source,
    })),
    skipDuplicates: true,
    select: {
      id: true,
      occurrenceKey: true,
      taskId: true,
      penaltyEntryId: true,
      eventId: true,
      profitDistributionCycleId: true,
      citizenId: true,
    },
  });
  const rowIdsByIdentity = new Map(
    rows.map((row) => [getIdentity(row, row.occurrenceKey), row.id]),
  );

  const failedRowIds = (
    await Promise.all(
      dueReminders.map(async ({ source, occurrenceKey, notification }) => {
        const rowId = rowIdsByIdentity.get(getIdentity(source, occurrenceKey));
        if (!rowId) return [];

        const isTriggered = await triggerNotificationsAfterSave(context, [
          notification,
        ]);

        return isTriggered ? [] : [rowId];
      }),
    )
  ).flat();

  if (failedRowIds.length > 0)
    await context.prisma.sentReminder.deleteMany({
      where: { id: { in: failedRowIds } },
    });

  return {
    dueReminderCount: dueReminders.length,
    sentReminderCount: rows.length - failedRowIds.length,
    failedReminderCount: failedRowIds.length,
  };
};
