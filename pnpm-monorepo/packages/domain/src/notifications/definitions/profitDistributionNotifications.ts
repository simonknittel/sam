import * as z from "zod/mini";
import { AppId } from "../../apps/appId.js";
import { getPayoutPhaseEnd } from "../../profitDistribution/payoutPhaseEnd.js";
import {
  defineNotification,
  MAXIMUM_TRIGGER_ITEM_COUNT,
} from "../notificationDefinition.js";
import { NotificationKind } from "../notificationKind.js";
import { DAY_FORMAT } from "./notificationTextFormat.js";

const cycleTriggerSchema = z.object({ cycleId: z.cuid2() });

const cycleLink = ({ cycleId }: { readonly cycleId: string }) =>
  `/app/sincome/${cycleId}`;

export const PROFIT_DISTRIBUTION_NOTIFICATIONS = {
  [NotificationKind.SincomePayoutStarted]: defineNotification({
    appId: AppId.ProfitDistribution,
    setting: { title: "Auszahlung gestartet" },
    trigger: cycleTriggerSchema,
    payload: {
      version: 1,
      schema: z.object({ cycleId: z.string(), cycleTitle: z.string() }),
    },
    text: ({ cycleTitle }) => ({
      title: "SINcome-Auszahlung gestartet",
      body: `Die Auszahlungsphase für den Zeitraum ${cycleTitle} wurde gestartet. Bitte stimme der Auszahlung zu.`,
    }),
    link: cycleLink,
  }),

  /**
   * `payoutEndsAt` is the last day of the payout phase, as midnight UTC (see
   * `toDateColumnValue()`). The time zone of the organization is east of UTC,
   * thus this instant is on the same day there.
   *
   * The reminder goes out on the morning of the last day of the payout phase
   * (see the reminder registry of the application package), thus it is
   * obsolete after one day.
   */
  [NotificationKind.SincomePayoutReminder]: defineNotification({
    appId: AppId.ProfitDistribution,
    setting: {
      title: "Erinnerung an die Zustimmung",
      description:
        "Am Morgen des letzten Tages der Auszahlungsphase, wenn ich noch nicht zugestimmt habe",
    },
    trigger: cycleTriggerSchema,
    payload: {
      version: 1,
      schema: z.object({
        cycleId: z.string(),
        cycleTitle: z.string(),
        payoutEndsAt: z.iso.datetime(),
      }),
    },
    text: ({ cycleTitle, payoutEndsAt }) => ({
      title: "SINcome: Zustimmung fehlt",
      body: `Letzter Tag der Auszahlungsphase für den Zeitraum ${cycleTitle}: ${DAY_FORMAT.format(new Date(payoutEndsAt))}. Bitte stimme der Auszahlung zu.`,
    }),
    link: cycleLink,
    pushExpiresAt: ({ payoutEndsAt }) =>
      getPayoutPhaseEnd(new Date(payoutEndsAt)),
    relevanceMinutes: 24 * 60,
  }),

  [NotificationKind.SincomePayoutDisbursed]: defineNotification({
    appId: AppId.ProfitDistribution,
    setting: { title: "Auszahlung erhalten" },
    trigger: z.object({
      cycleId: z.string(),
      changes: z
        .array(
          z.object({
            citizenId: z.string(),
            attribute: z.string(),
            enabled: z.boolean(),
          }),
        )
        .check(z.maxLength(MAXIMUM_TRIGGER_ITEM_COUNT)),
    }),
    payload: {
      version: 1,
      schema: z.object({
        cycleId: z.string(),
        cycleTitle: z.string(),
        auecAmount: z.number(),
      }),
    },
    text: ({ cycleTitle, auecAmount }) => ({
      title: "SINcome-Auszahlung erhalten",
      body: `Für den Zeitraum ${cycleTitle} hast du eine Auszahlung in Höhe von ${auecAmount.toLocaleString("de-DE")} aUEC erhalten.`,
    }),
    link: cycleLink,
  }),
};
