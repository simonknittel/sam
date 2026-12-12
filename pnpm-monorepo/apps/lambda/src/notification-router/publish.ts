import {
  storeOnSiteNotifications,
  type ApplicationContext,
  type OnSiteNotificationDraft,
} from "@sam-monorepo/application";
import { log } from "../common/logger";
import { publishOnSiteNotificationEvents } from "./soketi";
import { publishWebPushNotifications } from "./web-push";

export const publishNotifications = async (
  context: ApplicationContext,
  drafts: readonly OnSiteNotificationDraft[],
) => {
  if (drafts.length <= 0) return;

  const rows = await storeOnSiteNotifications(context, drafts);
  if (rows.length <= 0) return;

  const clearedReceiverIds = new Set(rows.map((row) => row.citizenId));

  await publishOnSiteNotificationEvents(rows);

  try {
    await publishWebPushNotifications(
      context,
      drafts.filter((draft) => clearedReceiverIds.has(draft.receiverId)),
    );
  } catch (error) {
    // The on-site notifications are already persisted at this point. A throw
    // would mark the SQS batch item as failed and the redelivery would
    // duplicate them, so web push failures only get logged.
    log.error("Failed to publish Web Push notifications", { error });
  }
};
