import type * as z from "zod/mini";
import type { AppId } from "../apps/appId.js";

export interface NotificationText {
  readonly title: string;
  readonly body: string;
}

/** The switch of the web push notifications of a kind */
export interface NotificationSetting {
  /** The settings page shows it under the name of the app */
  readonly title: string;
  readonly description?: string;
}

/** The decoration of a personal greeting in the notification center */
export enum NotificationGreeting {
  Birthday = "birthday",
  NewYear = "new_year",
  Welcome = "welcome",
}

/** The values of `urgency` of the web push protocol (RFC 8030) */
export enum WebPushUrgency {
  High = "high",
}

/**
 * One kind of notification. The id of the definition (`NotificationKind`) is
 * the stored type of the on-site notifications and the name of the trigger.
 * The functions are methods, thus the record of all definitions can have the
 * type of a definition with any payload.
 *
 * The stored rows keep their payload forever, and the notification center
 * renders each row. Thus a change of the payload schema must accept the
 * stored payloads, for example with an optional new field.
 */
export interface NotificationDefinition<
  TriggerSchema extends z.ZodMiniType = z.ZodMiniType,
  PayloadSchema extends z.ZodMiniType = z.ZodMiniType,
> {
  /**
   * The notification center shows the name of the app, and the settings page
   * lists the switch under it. Null for a notification of no app.
   */
  readonly appId: AppId | null;
  /** Null for a kind that the citizen cannot switch off */
  readonly setting: NotificationSetting | null;
  /**
   * The payload of the trigger (`triggerNotificationsAfterSave()`). The app
   * and the Lambda functions deploy independently (see `docs/development/releasing.md`),
   * thus a field that a trigger adds must be optional here.
   */
  readonly trigger: TriggerSchema;
  /** The payload of the stored on-site notification */
  readonly payload: {
    readonly version: number;
    readonly schema: PayloadSchema;
  };
  text(payload: z.output<PayloadSchema>): NotificationText;
  /** The page that the notification opens. Null for no page. */
  link(payload: z.output<PayloadSchema>): string | null;
  /**
   * The web push service drops a notification that it could not deliver
   * until this time. Without it, the notification lives for one day.
   */
  pushExpiresAt?(payload: z.output<PayloadSchema>, now: Date): Date;
  readonly pushUrgency?: WebPushUrgency;
  /**
   * The midnight job archives the notification this number of minutes after
   * its creation. Without it, the notification stays in the inbox until the
   * citizen archives it. Use it only for a notification that has no use after
   * this time.
   */
  readonly relevanceMinutes?: number;
  /**
   * A personal greeting: the notification center shows its decoration and no
   * name of an app
   */
  readonly greeting?: NotificationGreeting;
}

/** Gives the payload types to the functions of the definition */
export const defineNotification = <
  TriggerSchema extends z.ZodMiniType,
  PayloadSchema extends z.ZodMiniType,
>(
  definition: NotificationDefinition<TriggerSchema, PayloadSchema>,
) => definition;

/**
 * The limit only stops the loops over a malformed trigger: one trigger of the
 * app or of the salary payout has far fewer items. A trigger with more items
 * fails the validation, SQS moves it to the dead-letter queue, and nobody gets
 * its notifications.
 */
export const MAXIMUM_TRIGGER_ITEM_COUNT = 10_000;
