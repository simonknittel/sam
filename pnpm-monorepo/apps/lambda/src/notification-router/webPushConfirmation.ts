import {
  findWebPushSubscription,
  pruneWebPushSubscriptions,
  type ApplicationContext,
} from "@sam-monorepo/application";
import {
  WebPushPruneReason,
  type webPushConfirmationTriggerSchema,
} from "@sam-monorepo/domain";
import { sendNotification, WebPushError } from "web-push";
import type * as z from "zod";
import { log } from "../common/logger";
import { toLoggableWebPushError } from "./toLoggableWebPushError";
// Sets the VAPID details of web-push
import { WEB_PUSH_TIMEOUT_MILLISECONDS } from "./web-push";

export const sendWebPushConfirmation = async (
  context: ApplicationContext,
  payload: z.output<typeof webPushConfirmationTriggerSchema>,
) => {
  const subscription = await findWebPushSubscription(context, {
    subscriptionId: payload.subscriptionId,
  });

  if (!subscription) {
    log.warn("Subscription not found", {
      subscriptionId: payload.subscriptionId,
    });
    return;
  }

  // A confirmation goes directly to the new device. The notification
  // settings do not apply to it.
  // The keys of `public/service-worker.js` of the app
  const notificationPayload = JSON.stringify({
    title: "Browser-Benachrichtigungen aktiviert | SAM",
    body: "Du erhältst ab sofort Benachrichtigungen auf diesem Gerät.",
  });

  try {
    await sendNotification(
      { endpoint: subscription.endpoint, keys: subscription.keys },
      notificationPayload,
      {
        TTL: 60 * 60 * 24,
        urgency: "high",
        timeout: WEB_PUSH_TIMEOUT_MILLISECONDS,
      },
    );

    log.info("Test notification sent successfully", {
      subscriptionId: subscription.id,
    });
  } catch (error) {
    if (
      error instanceof WebPushError &&
      (error.statusCode === 410 || error.statusCode === 404)
    ) {
      log.warn("Subscription is no longer valid, removing from database", {
        subscriptionId: subscription.id,
        statusCode: error.statusCode,
      });

      await pruneWebPushSubscriptions(context, {
        subscriptions: [
          { subscriptionId: subscription.id, statusCode: error.statusCode },
        ],
        reason: WebPushPruneReason.Invalid,
      });
    } else {
      log.error("Error sending test notification", {
        error: toLoggableWebPushError(error),
        subscriptionId: subscription.id,
      });
    }
  }
};
