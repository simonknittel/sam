import {
  addDaysToLocalDate,
  CYCLE_PHASE_WHERE,
  CyclePhase,
  getLocalDate,
  NotificationKind,
  ORGANIZATION_TIMEZONE,
  toDateColumnValue,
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
 * The wall time ("HH:mm") of the reminders on the last day of the payout
 * phase, in the time zone of the organization
 */
const REMINDER_WALL_TIME = "07:30";

/**
 * The planned end of the payout phase is the last day (see
 * `toDateColumnValue()`), and the midnight job ends the phase after it (see
 * `getPayoutPhaseEnd()`)
 */
export const sincomePayoutReminder: ScheduledReminder = {
  key: ReminderKey.SincomePayout,
  findDue: async (context, now) => {
    const today = getLocalDate(now, ORGANIZATION_TIMEZONE);
    if (
      !isInCatchUpTime(getOrganizationInstant(today, REMINDER_WALL_TIME), now)
    )
      return [];

    const cycles = await context.prisma.profitDistributionCycle.findMany({
      where: {
        ...CYCLE_PHASE_WHERE[CyclePhase.Payout],
        payoutEndsAt: {
          gte: toDateColumnValue(today),
          lt: toDateColumnValue(addDaysToLocalDate(today, 1)),
        },
      },
      select: {
        id: true,
        sentReminders: selectSentReminders(ReminderKey.SincomePayout),
      },
    });
    const occurrenceKey = toLocalDateKey(today);

    return cycles.flatMap(({ id, sentReminders }) => {
      if (isSent(occurrenceKey, sentReminders)) return [];

      return [
        {
          source: { profitDistributionCycleId: id },
          occurrenceKey,
          notification: {
            type: NotificationKind.SincomePayoutReminder,
            payload: { cycleId: id },
          },
        },
      ];
    });
  },
};
