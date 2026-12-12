import {
  APP_NAMES,
  getNotificationContent,
  isNotificationKind,
  NOTIFICATION_DEFINITIONS,
  NotificationKind,
  parseOnSiteNotificationPayload,
  type NotificationDefinition,
  type NotificationGreeting,
} from "@sam-monorepo/domain";
import type { OnSiteNotificationRow } from "./types";

interface OnSiteNotificationRendering {
  readonly title: string;
  readonly body: string | null;
  readonly url: string | null;
  readonly appTitle: string | null;
  readonly decoration: NotificationGreeting | null;
  readonly eventInvitation?: {
    readonly eventId: string;
    readonly eventName: string;
    readonly invitationId: string;
  };
}

/** A greeting is a personal message, thus the row shows no app name */
const getAppTitle = (definition: NotificationDefinition) =>
  definition.greeting || definition.appId === null
    ? null
    : APP_NAMES[definition.appId];

/**
 * Unknown types, unknown payload versions and invalid payloads (rows outlive
 * schema changes) fall back to a generic rendering.
 */
export const renderOnSiteNotification = (
  notification: Pick<
    OnSiteNotificationRow,
    "notificationType" | "payload" | "payloadVersion"
  >,
): OnSiteNotificationRendering => {
  const definition: NotificationDefinition | null = isNotificationKind(
    notification.notificationType,
  )
    ? NOTIFICATION_DEFINITIONS[notification.notificationType]
    : null;
  const appTitle = definition ? getAppTitle(definition) : null;

  const parsed = parseOnSiteNotificationPayload(notification);
  if (!parsed)
    return {
      title: "Benachrichtigung",
      body: null,
      url: null,
      appTitle,
      decoration: null,
    };

  return {
    ...getNotificationContent(parsed),
    appTitle,
    decoration: definition?.greeting ?? null,
    // The row shows the answer buttons of the invitation
    ...(parsed.notificationType === NotificationKind.EventInvitationCreated && {
      eventInvitation: {
        eventId: parsed.payload.eventId,
        eventName: parsed.payload.eventName,
        invitationId: parsed.payload.invitationId,
      },
    }),
  };
};
