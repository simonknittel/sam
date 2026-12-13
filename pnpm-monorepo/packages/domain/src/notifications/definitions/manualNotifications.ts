import * as z from "zod/mini";
import { AppId } from "../../apps/appId.js";
import {
  MANUAL_NOTIFICATION_BODY_MAX_LENGTH,
  MANUAL_NOTIFICATION_TITLE_MAX_LENGTH,
} from "../../manualNotifications/manualNotificationLimits.js";
import { defineNotification } from "../notificationDefinition.js";
import { NotificationKind } from "../notificationKind.js";

export const MANUAL_NOTIFICATIONS = {
  [NotificationKind.ManualNotification]: defineNotification({
    appId: AppId.ManualNotifications,
    setting: {
      title: "Neue Benachrichtigung",
      description: "Von einem Mitglied manuell gesendet",
    },
    trigger: z.object({ manualNotificationId: z.cuid2() }),
    payload: {
      version: 1,
      schema: z.object({
        title: z
          .string()
          .check(z.maxLength(MANUAL_NOTIFICATION_TITLE_MAX_LENGTH)),
        body: z
          .string()
          .check(z.maxLength(MANUAL_NOTIFICATION_BODY_MAX_LENGTH)),
      }),
    },
    text: ({ title, body }) => ({ title, body }),
    link: () => null,
  }),
};
