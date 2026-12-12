import {
  isNotificationKind,
  NOTIFICATION_DEFINITIONS,
  WEB_PUSH_CONFIRMATION_TRIGGER,
  webPushConfirmationTriggerSchema,
  type NotificationDefinition,
  type NotificationTrigger,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { LEGACY_TRIGGER_TYPES } from "./legacyTriggerTypes";

/**
 * The event of `createEventBridgeNotificationTrigger()` of the infrastructure
 * package. The trigger schema of the definition checks the payload. The app
 * and this function deploy independently (see docs/releasing.md), thus a field
 * that one side adds to a trigger schema must be optional.
 */
const envelopeSchema = z.object({
  type: z.string().max(100),
  payload: z.unknown(),
  requestId: z.cuid2(),
});

export interface RouterRequest {
  readonly requestId: string;
  readonly trigger: NotificationTrigger;
}

const parseTrigger = (type: string, payload: unknown): NotificationTrigger => {
  if (type === WEB_PUSH_CONFIRMATION_TRIGGER)
    return { type, payload: webPushConfirmationTriggerSchema.parse(payload) };

  if (!isNotificationKind(type))
    throw new Error(`Unknown notification type: ${type}`);

  const definition: NotificationDefinition = NOTIFICATION_DEFINITIONS[type];

  return {
    type,
    payload: definition.trigger.parse(payload),
  } as NotificationTrigger;
};

/** Throws for an invalid request: SQS gives it again, then to the DLQ */
export const parseRouterRequest = (body: unknown): RouterRequest => {
  const envelope = envelopeSchema.parse(body);

  return {
    requestId: envelope.requestId,
    trigger: parseTrigger(
      LEGACY_TRIGGER_TYPES.get(envelope.type) ?? envelope.type,
      envelope.payload,
    ),
  };
};
