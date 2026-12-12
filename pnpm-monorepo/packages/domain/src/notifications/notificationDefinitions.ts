import * as z from "zod/mini";
import {
  roleAddedNotification,
  roleLevelIncreasedNotification,
} from "./definitions/careerNotifications.js";
import {
  eventApplicationAnsweredNotification,
  eventApplicationCreatedNotification,
  eventBriefingPublishedNotification,
  eventBriefingUpdatedNotification,
  eventCreatedNotification,
  eventDeletedNotification,
  eventInvitationAnsweredNotification,
  eventInvitationCreatedNotification,
  eventLineupEnabledNotification,
  eventManagerAddedNotification,
  eventMorningReminderNotification,
  eventParticipationAddedNotification,
  eventParticipationChangedNotification,
  eventParticipationRemovedNotification,
  eventPositionApplicationCreatedNotification,
  eventPositionAssignedNotification,
  eventPositionUnassignedNotification,
  eventPositionVacatedNotification,
  eventRescheduledNotification,
  eventStartingNotification,
  eventUpdatedNotification,
} from "./definitions/eventNotifications.js";
import { fleetUpdateReminderNotification } from "./definitions/fleetNotifications.js";
import {
  birthdayNotification,
  newYearNotification,
  welcomeNotification,
} from "./definitions/greetingNotifications.js";
import { manualNotification } from "./definitions/manualNotifications.js";
import {
  penaltyEntryCreatedNotification,
  penaltyEntryDeletedNotification,
  penaltyEntryExpiredNotification,
} from "./definitions/penaltyPointNotifications.js";
import {
  sincomePayoutDisbursedNotification,
  sincomePayoutReminderNotification,
  sincomePayoutStartedNotification,
} from "./definitions/profitDistributionNotifications.js";
import { silcTransactionCreatedNotification } from "./definitions/silcNotifications.js";
import {
  taskAcceptedNotification,
  taskAssignmentUpdatedNotification,
  taskCancelledNotification,
  taskCompletedNotification,
  taskCreatedNotification,
  taskDeadlineReminderNotification,
  taskDeletedNotification,
} from "./definitions/taskNotifications.js";
import {
  wikiCitizenMentionedNotification,
  wikiPageReportedNotification,
} from "./definitions/wikiNotifications.js";
import type {
  NotificationDefinition,
  NotificationText,
  WebPushUrgency,
} from "./notificationDefinition.js";
import {
  isNotificationKind,
  NOTIFICATION_KINDS,
  NotificationKind,
} from "./notificationKind.js";

/**
 * To add a kind, see "How to add a notification kind" in
 * `docs/architecture.md`
 */
export const NOTIFICATION_DEFINITIONS = {
  [NotificationKind.EventCreated]: eventCreatedNotification,
  [NotificationKind.EventUpdated]: eventUpdatedNotification,
  [NotificationKind.EventRescheduled]: eventRescheduledNotification,
  [NotificationKind.EventDeleted]: eventDeletedNotification,
  [NotificationKind.EventLineupEnabled]: eventLineupEnabledNotification,
  [NotificationKind.EventPositionAssigned]: eventPositionAssignedNotification,
  [NotificationKind.EventPositionUnassigned]:
    eventPositionUnassignedNotification,
  [NotificationKind.EventBriefingPublished]: eventBriefingPublishedNotification,
  [NotificationKind.EventBriefingUpdated]: eventBriefingUpdatedNotification,
  [NotificationKind.EventMorningReminder]: eventMorningReminderNotification,
  [NotificationKind.EventStarting]: eventStartingNotification,
  [NotificationKind.EventParticipationAdded]:
    eventParticipationAddedNotification,
  [NotificationKind.EventParticipationRemoved]:
    eventParticipationRemovedNotification,
  [NotificationKind.EventInvitationCreated]: eventInvitationCreatedNotification,
  [NotificationKind.EventApplicationAnswered]:
    eventApplicationAnsweredNotification,
  [NotificationKind.EventManagerAdded]: eventManagerAddedNotification,
  [NotificationKind.EventParticipationChanged]:
    eventParticipationChangedNotification,
  [NotificationKind.EventPositionVacated]: eventPositionVacatedNotification,
  [NotificationKind.EventPositionApplicationCreated]:
    eventPositionApplicationCreatedNotification,
  [NotificationKind.EventInvitationAnswered]:
    eventInvitationAnsweredNotification,
  [NotificationKind.EventApplicationCreated]:
    eventApplicationCreatedNotification,
  [NotificationKind.FleetUpdateReminder]: fleetUpdateReminderNotification,
  [NotificationKind.RoleAdded]: roleAddedNotification,
  [NotificationKind.RoleLevelIncreased]: roleLevelIncreasedNotification,
  [NotificationKind.ManualNotification]: manualNotification,
  [NotificationKind.SilcTransactionCreated]: silcTransactionCreatedNotification,
  [NotificationKind.SincomePayoutStarted]: sincomePayoutStartedNotification,
  [NotificationKind.SincomePayoutReminder]: sincomePayoutReminderNotification,
  [NotificationKind.SincomePayoutDisbursed]: sincomePayoutDisbursedNotification,
  [NotificationKind.Birthday]: birthdayNotification,
  [NotificationKind.NewYear]: newYearNotification,
  [NotificationKind.PenaltyEntryCreated]: penaltyEntryCreatedNotification,
  [NotificationKind.PenaltyEntryExpired]: penaltyEntryExpiredNotification,
  [NotificationKind.PenaltyEntryDeleted]: penaltyEntryDeletedNotification,
  [NotificationKind.TaskCreated]: taskCreatedNotification,
  [NotificationKind.TaskAssignmentUpdated]: taskAssignmentUpdatedNotification,
  [NotificationKind.TaskAccepted]: taskAcceptedNotification,
  [NotificationKind.TaskDeadlineReminder]: taskDeadlineReminderNotification,
  [NotificationKind.TaskCompleted]: taskCompletedNotification,
  [NotificationKind.TaskCancelled]: taskCancelledNotification,
  [NotificationKind.TaskDeleted]: taskDeletedNotification,
  [NotificationKind.WikiPageReported]: wikiPageReportedNotification,
  [NotificationKind.WikiCitizenMentioned]: wikiCitizenMentionedNotification,
  [NotificationKind.Welcome]: welcomeNotification,
} as const satisfies Record<NotificationKind, NotificationDefinition>;

type NotificationDefinitions = typeof NOTIFICATION_DEFINITIONS;

export type NotificationTriggerPayload<Kind extends NotificationKind> = z.input<
  NotificationDefinitions[Kind]["trigger"]
>;

export type OnSiteNotificationPayload<Kind extends NotificationKind> = z.output<
  NotificationDefinitions[Kind]["payload"]["schema"]
>;

export type ParsedOnSiteNotificationPayload = {
  [Kind in NotificationKind]: {
    readonly notificationType: Kind;
    readonly payload: OnSiteNotificationPayload<Kind>;
  };
}[NotificationKind];

/**
 * The confirmation of a new web push subscription. It is not a kind: the push
 * goes only to the new device, without an on-site notification and without a
 * setting.
 */
export const WEB_PUSH_CONFIRMATION_TRIGGER = "web_push_subscribed";

export const webPushConfirmationTriggerSchema = z.object({
  subscriptionId: z.cuid2(),
});

/** A request to the notification router */
export type NotificationTrigger =
  | {
      [Kind in NotificationKind]: {
        readonly type: Kind;
        readonly payload: NotificationTriggerPayload<Kind>;
      };
    }[NotificationKind]
  | {
      readonly type: typeof WEB_PUSH_CONFIRMATION_TRIGGER;
      readonly payload: z.input<typeof webPushConfirmationTriggerSchema>;
    };

/** The kinds that the citizen can switch off, in the sequence of the page */
export const NOTIFICATION_KINDS_WITH_SETTING: readonly NotificationKind[] =
  NOTIFICATION_KINDS.filter(
    (kind) => NOTIFICATION_DEFINITIONS[kind].setting !== null,
  );

/**
 * Returns `null` for unknown types, unknown versions and invalid payloads, so
 * that the callers can fall back to a generic rendering
 */
export const parseOnSiteNotificationPayload = (notification: {
  readonly notificationType: string;
  readonly payload: unknown;
  readonly payloadVersion: number;
}): ParsedOnSiteNotificationPayload | null => {
  if (!isNotificationKind(notification.notificationType)) return null;

  const definition: NotificationDefinition =
    NOTIFICATION_DEFINITIONS[notification.notificationType];
  if (notification.payloadVersion !== definition.payload.version) return null;

  const result = definition.payload.schema.safeParse(notification.payload);
  if (!result.success) return null;

  return {
    notificationType: notification.notificationType,
    payload: result.data,
  } as ParsedOnSiteNotificationPayload;
};

export interface NotificationContent extends NotificationText {
  readonly url: string | null;
}

/** The text and the link of the notification center and of web push */
export const getNotificationContent = (
  notification: ParsedOnSiteNotificationPayload,
): NotificationContent => {
  const definition: NotificationDefinition =
    NOTIFICATION_DEFINITIONS[notification.notificationType];

  return {
    ...definition.text(notification.payload),
    url: definition.link(notification.payload),
  };
};

const DEFAULT_PUSH_LIFETIME_MILLISECONDS = 24 * 60 * 60 * 1000;

export interface WebPushDeliveryOptions {
  readonly expiresAt: Date;
  readonly urgency: WebPushUrgency | null;
}

export const getWebPushDeliveryOptions = (
  notification: ParsedOnSiteNotificationPayload,
  now: Date,
): WebPushDeliveryOptions => {
  const definition: NotificationDefinition =
    NOTIFICATION_DEFINITIONS[notification.notificationType];

  return {
    expiresAt:
      definition.pushExpiresAt?.(notification.payload, now) ??
      new Date(now.getTime() + DEFAULT_PUSH_LIFETIME_MILLISECONDS),
    urgency: definition.pushUrgency ?? null,
  };
};
