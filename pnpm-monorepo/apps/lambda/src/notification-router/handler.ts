import {
  findNotificationDrafts,
  type ApplicationContext,
} from "@sam-monorepo/application";
import {
  WEB_PUSH_CONFIRMATION_TRIGGER,
  type NotificationTrigger,
} from "@sam-monorepo/domain";
import { publishNotifications } from "./publish";
import { sendWebPushConfirmation } from "./webPushConfirmation";

export const routeNotification = async (
  context: ApplicationContext,
  trigger: NotificationTrigger,
) => {
  if (trigger.type === WEB_PUSH_CONFIRMATION_TRIGGER) {
    await sendWebPushConfirmation(context, trigger.payload);
    return;
  }

  await publishNotifications(
    context,
    await findNotificationDrafts(context, trigger.type, trigger.payload),
  );
};
