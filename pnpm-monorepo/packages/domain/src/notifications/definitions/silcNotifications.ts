import * as z from "zod/mini";
import { AppId } from "../../apps/appId.js";
import {
  defineNotification,
  MAXIMUM_TRIGGER_ITEM_COUNT,
} from "../notificationDefinition.js";
import { NotificationKind } from "../notificationKind.js";

export const SILC_NOTIFICATIONS = {
  [NotificationKind.SilcTransactionCreated]: defineNotification({
    appId: AppId.Silc,
    setting: { title: "Neue Transaktion" },
    trigger: z.object({
      transactionIds: z
        .array(z.cuid())
        .check(z.maxLength(MAXIMUM_TRIGGER_ITEM_COUNT)),
    }),
    payload: {
      version: 1,
      schema: z.object({
        transactionId: z.string(),
        value: z.number(),
        description: z.nullable(z.string()),
      }),
    },
    text: ({ value, description }) => {
      const amount = `${value.toLocaleString("de", { signDisplay: "always" })} SILC`;

      return {
        title: "SILC-Transaktion erhalten",
        body: description ? `${amount} - ${description}` : amount,
      };
    },
    link: () => null,
  }),
};
