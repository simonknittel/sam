import {
  FLEET_UPDATE_REMINDER_UNCHANGED_MONTHS,
  NotificationKind,
} from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import { findFleetUpdateReminderRecipient } from "../notifications/recipients/fleetUpdateReminder.js";
import { ReminderKey, sendReminders } from "../reminders/reminders.js";
import { withSpan } from "../withSpan.js";

export interface SendDueFleetUpdateReminderInput {
  readonly citizenId: string;
}

/**
 * The last change of the citizen to their own ships. Each write of a ship
 * sets `updatedAt`, also the delete. Some ships have only `createdAt`. The
 * first login (`welcomedAt`) counts as a change, thus the time of a citizen
 * without ships starts with it. Null for a citizen without ships and without
 * a login.
 */
const findLastFleetChange = async (
  context: ApplicationContext,
  citizenId: string,
): Promise<Date | null> => {
  const [citizen, ships] = await Promise.all([
    context.prisma.citizen.findUnique({
      where: { id: citizenId },
      select: { welcomedAt: true },
    }),
    context.prisma.ship.aggregate({
      where: { ownerId: citizenId },
      _max: { createdAt: true, updatedAt: true },
    }),
  ]);

  const changes = [
    citizen?.welcomedAt,
    ships._max.createdAt,
    ships._max.updatedAt,
  ].filter((change) => change instanceof Date);
  if (changes.length <= 0) return null;

  return new Date(Math.max(...changes.map((change) => change.getTime())));
};

/**
 * The citizen gets one reminder for each last change (the occurrence of the
 * sent reminder): the next reminder comes only after a new change and the
 * same time again. The app calls it on the first visit of the day of the
 * citizen, thus it has no catch-up time. A failed trigger deletes the sent
 * reminder, thus the next visit tries again. For this, the trigger of the
 * context must throw the failure: the app does not defer the send here.
 */
export const sendDueFleetUpdateReminder = (
  context: ApplicationContext,
  input: SendDueFleetUpdateReminderInput,
): Promise<void> =>
  withSpan(context, "sendDueFleetUpdateReminder", async () => {
    const lastFleetChange = await findLastFleetChange(context, input.citizenId);
    if (!lastFleetChange) return;

    const unchangedSince = context.now();
    unchangedSince.setUTCMonth(
      unchangedSince.getUTCMonth() - FLEET_UPDATE_REMINDER_UNCHANGED_MONTHS,
    );
    if (lastFleetChange > unchangedSince) return;

    const occurrenceKey = lastFleetChange.toISOString();
    const sentReminder = await context.prisma.sentReminder.findUnique({
      where: {
        citizenId_reminderKey_occurrenceKey: {
          citizenId: input.citizenId,
          reminderKey: ReminderKey.FleetUpdate,
          occurrenceKey,
        },
      },
      select: { id: true },
    });
    if (sentReminder) return;

    // The router does this check too. Here a citizen who cannot get the
    // reminder gets no sent reminder, thus the citizen gets the reminder after
    // a change of the permissions.
    const recipient = await findFleetUpdateReminderRecipient(context, {
      citizenId: input.citizenId,
    });
    if (!recipient) return;

    await sendReminders(context, ReminderKey.FleetUpdate, [
      {
        source: { citizenId: input.citizenId },
        occurrenceKey,
        notification: {
          type: NotificationKind.FleetUpdateReminder,
          payload: { citizenId: input.citizenId },
        },
      },
    ]);
  });
