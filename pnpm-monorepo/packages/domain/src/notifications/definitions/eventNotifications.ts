import * as z from "zod/mini";
import { AppId } from "../../apps/appId.js";
import { FREQUENT_AUTOMATIONS_INTERVAL_MINUTES } from "../../automations/frequentAutomationsInterval.js";
import { EVENT_PARTICIPATION_TEXT_MAX_LENGTH } from "../../events/eventLimits.js";
import {
  LINEUP_MAX_POSITIONS,
  MAXIMUM_POSITION_NAME_LENGTH,
} from "../../events/lineupLimits.js";
import {
  defineNotification,
  WebPushUrgency,
} from "../notificationDefinition.js";
import { NotificationKind } from "../notificationKind.js";
import {
  formatDateTime,
  TIME_FORMAT,
  UNKNOWN_CITIZEN,
} from "./notificationTextFormat.js";

export enum EventParticipationChange {
  SignedUp = "signed_up",
  Cancelled = "cancelled",
}

export enum EventInvitationAnswer {
  Accepted = "accepted",
  Declined = "declined",
}

export enum EventApplicationAnswer {
  Approved = "approved",
  Declined = "declined",
}

const MILLISECONDS_PER_MINUTE = 60 * 1000;

const eventTriggerSchema = z.object({
  eventId: z.cuid(),
});

const eventActorTriggerSchema = z.object({
  eventId: z.cuid(),
  /**
   * The citizen who caused the notification gets none. Null when no citizen
   * caused it (for example the Discord sync), or when the actor has no
   * citizen.
   */
  actorCitizenId: z.optional(z.nullable(z.cuid())),
});

const eventCitizenTriggerSchema = z.object({
  eventId: z.cuid(),
  citizenId: z.cuid(),
});

const participationTextSchema = z.nullable(
  z.string().check(z.maxLength(EVENT_PARTICIPATION_TEXT_MAX_LENGTH)),
);

const positionNameTriggerSchema = z
  .string()
  .check(z.maxLength(MAXIMUM_POSITION_NAME_LENGTH));

const eventPayloadSchema = z.object({
  eventId: z.string(),
  eventName: z.string(),
});

/** One citizen can hold each position of a lineup */
const positionNamesPayloadSchema = z
  .array(z.string())
  .check(z.maxLength(LINEUP_MAX_POSITIONS));

const eventLink = ({ eventId }: { readonly eventId: string }) =>
  `/app/events/${eventId}`;

const eventLineupLink = ({ eventId }: { readonly eventId: string }) =>
  `/app/events/${eventId}/lineup`;

const eventParticipantsLink = ({ eventId }: { readonly eventId: string }) =>
  `/app/events/${eventId}/participants`;

const eventBriefingLink = ({ eventId }: { readonly eventId: string }) =>
  `/app/events/${eventId}/briefing`;

const eventPositionPayloadSchema = z.object({
  eventId: z.string(),
  eventName: z.string(),
  positionName: z.string(),
});

export const EVENT_NOTIFICATIONS = {
  [NotificationKind.EventCreated]: defineNotification({
    appId: AppId.Events,
    setting: { title: "Neues Event" },
    trigger: eventActorTriggerSchema,
    payload: { version: 1, schema: eventPayloadSchema },
    text: ({ eventName }) => ({ title: "Neues Event", body: eventName }),
    link: eventLink,
  }),

  [NotificationKind.EventUpdated]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Aktualisierung",
      description:
        "Nur bei eigener Teilnahme. Bei Änderung des Titels, der Beschreibung, des Endes und des Ortes.",
    },
    trigger: eventActorTriggerSchema,
    payload: { version: 1, schema: eventPayloadSchema },
    text: ({ eventName }) => ({ title: "Event aktualisiert", body: eventName }),
    link: eventLink,
  }),

  /**
   * `startTime` is the new start at the delivery, thus a second move before the
   * delivery shows the newest start
   */
  [NotificationKind.EventRescheduled]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Verschiebung",
      description: "Nur bei eigener Teilnahme. Wenn sich der Beginn ändert.",
    },
    trigger: z.object({
      eventId: z.cuid(),
      actorCitizenId: z.nullable(z.cuid()),
    }),
    payload: {
      version: 1,
      schema: z.object({
        eventId: z.string(),
        eventName: z.string(),
        startTime: z.iso.datetime(),
      }),
    },
    text: ({ eventName, startTime }) => ({
      title: "Event verschoben",
      body: `${eventName} beginnt jetzt am ${formatDateTime(startTime)}.`,
    }),
    link: eventLink,
  }),

  [NotificationKind.EventDeleted]: defineNotification({
    appId: AppId.Events,
    setting: { title: "Absagen", description: "Nur bei eigener Teilnahme" },
    trigger: eventActorTriggerSchema,
    payload: { version: 1, schema: z.object({ eventName: z.string() }) },
    text: ({ eventName }) => ({ title: "Event gelöscht", body: eventName }),
    link: () => null,
  }),

  /**
   * `positionNames` are the positions of the receiver at the publication. Some
   * stored rows do not have the field.
   */
  [NotificationKind.EventLineupEnabled]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Aufstellung veröffentlicht",
      description: "Nur bei eigener Teilnahme",
    },
    trigger: eventActorTriggerSchema,
    payload: {
      version: 1,
      schema: z.object({
        eventId: z.string(),
        eventName: z.string(),
        positionNames: z.optional(positionNamesPayloadSchema),
      }),
    },
    text: ({ eventName, positionNames }) => ({
      title: "Aufstellung veröffentlicht",
      body:
        positionNames && positionNames.length > 0
          ? `${eventName} – ${positionNames.length === 1 ? "Dein Posten" : "Deine Posten"}: ${positionNames.join(", ")}`
          : eventName,
    }),
    link: eventLineupLink,
  }),

  [NotificationKind.EventPositionAssigned]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Posten zugeteilt",
      description:
        "Wenn mich ein Manager in der veröffentlichten Aufstellung einem Posten zuteilt",
    },
    trigger: z.object({ positionId: z.cuid(), citizenId: z.cuid() }),
    payload: { version: 1, schema: eventPositionPayloadSchema },
    text: ({ eventName, positionName }) => ({
      title: "Posten zugeteilt",
      body: `${positionName} – ${eventName}`,
    }),
    link: eventLineupLink,
  }),

  /**
   * The receiver no longer holds the position: a manager removed the receiver,
   * gave the position to a different citizen or deleted the position. The
   * position can be deleted, thus the trigger carries its name.
   */
  [NotificationKind.EventPositionUnassigned]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Nicht mehr eingeteilt",
      description:
        "Wenn ich in der veröffentlichten Aufstellung einen Posten verliere",
    },
    trigger: z.object({
      eventId: z.cuid(),
      citizenId: z.cuid(),
      /** Null when the change deleted the position */
      positionId: z.nullable(z.cuid()),
      positionName: positionNameTriggerSchema,
    }),
    payload: { version: 1, schema: eventPositionPayloadSchema },
    text: ({ eventName, positionName }) => ({
      title: "Nicht mehr eingeteilt",
      body: `${positionName} – ${eventName}`,
    }),
    link: eventLineupLink,
  }),

  [NotificationKind.EventBriefingPublished]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Briefing veröffentlicht",
      description: "Wenn das Briefing eines Events für mich freigegeben wird",
    },
    trigger: eventActorTriggerSchema,
    payload: { version: 1, schema: eventPayloadSchema },
    text: ({ eventName }) => ({
      title: "Briefing veröffentlicht",
      body: eventName,
    }),
    link: eventBriefingLink,
  }),

  [NotificationKind.EventBriefingUpdated]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Briefing aktualisiert",
      description:
        "Wenn ein Manager auf eine Änderung am Briefing hinweist, das ich lesen kann",
    },
    trigger: z.object({
      eventId: z.cuid(),
      actorCitizenId: z.nullable(z.cuid()),
    }),
    payload: { version: 1, schema: eventPayloadSchema },
    text: ({ eventName }) => ({
      title: "Briefing aktualisiert",
      body: eventName,
    }),
    link: eventBriefingLink,
  }),

  /**
   * The reminder goes out at 07:30 for the events that start before 07:30 of
   * the next day (see the reminder registry of the application package), thus
   * it is obsolete after one day
   */
  [NotificationKind.EventMorningReminder]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Erinnerung am Morgen",
      description:
        "Nur bei eigener Teilnahme. Um 7:30 Uhr für die Events bis zum nächsten Morgen.",
    },
    trigger: eventTriggerSchema,
    payload: {
      version: 1,
      schema: z.object({
        eventId: z.string(),
        eventName: z.string(),
        startTime: z.iso.datetime(),
      }),
    },
    text: ({ eventName, startTime }) => ({
      title: `Event beginnt um ${TIME_FORMAT.format(new Date(startTime))} Uhr`,
      body: eventName,
    }),
    link: eventLink,
    pushExpiresAt: ({ startTime }) => new Date(startTime),
    relevanceMinutes: 24 * 60,
  }),

  /**
   * The reminder goes out about one run interval of the frequent automations
   * before the start (see `eventStartingReminder` of the application package),
   * thus it is obsolete when the event begins. `startTime` is optional: the
   * stored rows do not all have it.
   */
  [NotificationKind.EventStarting]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Event beginnt bald",
      description: `Nur bei eigener Teilnahme. ${FREQUENT_AUTOMATIONS_INTERVAL_MINUTES} Minuten vor Event-Start.`,
    },
    trigger: eventTriggerSchema,
    payload: {
      version: 1,
      schema: z.object({
        eventId: z.string(),
        eventName: z.string(),
        startTime: z.optional(z.iso.datetime()),
      }),
    },
    text: ({ eventName }) => ({
      title: `Event beginnt in ${FREQUENT_AUTOMATIONS_INTERVAL_MINUTES} Minuten`,
      body: eventName,
    }),
    link: eventLink,
    pushExpiresAt: ({ startTime }, now) =>
      startTime
        ? new Date(startTime)
        : new Date(
            now.getTime() +
              FREQUENT_AUTOMATIONS_INTERVAL_MINUTES * MILLISECONDS_PER_MINUTE,
          ),
    pushUrgency: WebPushUrgency.High,
    relevanceMinutes: FREQUENT_AUTOMATIONS_INTERVAL_MINUTES,
  }),

  [NotificationKind.EventParticipationAdded]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Anmeldung durch Manager",
      description: "Wenn mich ein Manager zu einem Event hinzufügt",
    },
    trigger: eventCitizenTriggerSchema,
    payload: { version: 1, schema: eventPayloadSchema },
    text: ({ eventName }) => ({
      title: "Zum Event hinzugefügt",
      body: `Du wurdest zum Event "${eventName}" hinzugefügt.`,
    }),
    link: eventLink,
  }),

  [NotificationKind.EventParticipationRemoved]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Abmeldung durch Manager",
      description: "Wenn mich ein Manager von einem Event entfernt",
    },
    trigger: z.object({
      eventId: z.cuid(),
      citizenId: z.cuid(),
      reason: participationTextSchema,
    }),
    payload: {
      version: 1,
      schema: z.object({
        eventId: z.string(),
        eventName: z.string(),
        reason: z.nullable(z.string()),
      }),
    },
    text: ({ eventName, reason }) => {
      const body = `Du wurdest vom Event "${eventName}" entfernt.`;

      return {
        title: "Vom Event entfernt",
        body: reason ? `${body} Grund: ${reason}` : body,
      };
    },
    link: eventLink,
  }),

  /**
   * `invitationId` lets the notification center ask for the current state of
   * the invitation, thus it shows the buttons only while the invitation is
   * open. `invitedByHandle` is null for a manager without a handle or without
   * a citizen.
   */
  [NotificationKind.EventInvitationCreated]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Einladung",
      description: "Wenn mich ein Manager zu einem Event einlädt",
    },
    trigger: z.object({ invitationId: z.cuid2() }),
    payload: {
      version: 1,
      schema: z.object({
        eventId: z.string(),
        eventName: z.string(),
        invitationId: z.string(),
        invitedByHandle: z.nullable(z.string()),
        message: z.nullable(z.string()),
      }),
    },
    text: ({ eventName, invitedByHandle, message }) => {
      const body = `${invitedByHandle ?? UNKNOWN_CITIZEN} hat dich zum Event "${eventName}" eingeladen.`;

      return {
        title: "Einladung zum Event",
        body: message ? `${body} Nachricht: ${message}` : body,
      };
    },
    link: eventLink,
  }),

  [NotificationKind.EventApplicationAnswered]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Antwort auf Teilnahmeanfrage",
      description:
        "Wenn ein Manager meine Teilnahmeanfrage annimmt oder ablehnt",
    },
    trigger: z.object({
      eventId: z.cuid(),
      citizenId: z.cuid(),
      answer: z.enum(EventApplicationAnswer),
      reason: participationTextSchema,
    }),
    payload: {
      version: 1,
      schema: z.object({
        eventId: z.string(),
        eventName: z.string(),
        answer: z.enum(EventApplicationAnswer),
        reason: z.nullable(z.string()),
      }),
    },
    text: ({ eventName, answer, reason }) => {
      switch (answer) {
        case EventApplicationAnswer.Approved:
          return {
            title: "Teilnahmeanfrage angenommen",
            body: `Du bist jetzt für das Event "${eventName}" angemeldet.`,
          };

        case EventApplicationAnswer.Declined: {
          const body = `Deine Teilnahmeanfrage für das Event "${eventName}" wurde abgelehnt.`;

          return {
            title: "Teilnahmeanfrage abgelehnt",
            body: reason ? `${body} Grund: ${reason}` : body,
          };
        }

        default:
          throw new Error(
            `Unknown application answer: ${answer satisfies never}`,
          );
      }
    },
    link: eventLink,
  }),

  [NotificationKind.EventManagerAdded]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Als Manager eingetragen",
      description: "Wenn mich jemand als Manager eines Events einträgt",
    },
    trigger: eventCitizenTriggerSchema,
    payload: { version: 1, schema: eventPayloadSchema },
    text: ({ eventName }) => ({
      title: "Als Manager eingetragen",
      body: eventName,
    }),
    link: eventLink,
  }),

  /** `citizenHandle` is null for a citizen without a handle */
  [NotificationKind.EventParticipationChanged]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "An- und Abmeldungen",
      description:
        "Nur als Organisator oder Manager eines Events. Ab 24 Stunden vor dem Beginn.",
    },
    trigger: z.object({
      eventId: z.cuid(),
      citizenId: z.cuid(),
      change: z.enum(EventParticipationChange),
    }),
    payload: {
      version: 1,
      schema: z.object({
        eventId: z.string(),
        eventName: z.string(),
        citizenHandle: z.nullable(z.string()),
        change: z.enum(EventParticipationChange),
      }),
    },
    text: ({ eventName, citizenHandle, change }) => {
      const handle = citizenHandle ?? UNKNOWN_CITIZEN;

      switch (change) {
        case EventParticipationChange.SignedUp:
          return {
            title: "Neue Anmeldung",
            body: `${handle} hat sich angemeldet – ${eventName}`,
          };

        case EventParticipationChange.Cancelled:
          return {
            title: "Abmeldung",
            body: `${handle} hat sich abgemeldet – ${eventName}`,
          };

        default:
          throw new Error(
            `Unknown participation change: ${change satisfies never}`,
          );
      }
    },
    link: eventParticipantsLink,
  }),

  /**
   * The positions that a participant gave free with the cancellation. The
   * cancellation removed the citizen from the positions, thus the trigger
   * carries their names.
   */
  [NotificationKind.EventPositionVacated]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Posten frei geworden",
      description:
        "Nur als Organisator oder Manager eines Events. Wenn sich ein eingeteilter Teilnehmer abmeldet.",
    },
    trigger: z.object({
      eventId: z.cuid(),
      citizenId: z.cuid(),
      positionNames: z
        .array(positionNameTriggerSchema)
        .check(z.maxLength(LINEUP_MAX_POSITIONS)),
    }),
    payload: {
      version: 1,
      schema: z.object({
        eventId: z.string(),
        eventName: z.string(),
        citizenHandle: z.nullable(z.string()),
        positionNames: positionNamesPayloadSchema,
      }),
    },
    text: ({ eventName, citizenHandle, positionNames }) => ({
      title: "Posten frei geworden",
      body: `${citizenHandle ?? UNKNOWN_CITIZEN} hat sich abgemeldet. Frei: ${positionNames.join(", ")} – ${eventName}`,
    }),
    link: eventLineupLink,
  }),

  [NotificationKind.EventPositionApplicationCreated]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Neue Bewerbung",
      description:
        "Nur als Organisator oder Manager eines Events. Wenn sich jemand für einen Posten bewirbt.",
    },
    trigger: z.object({ applicationId: z.cuid() }),
    payload: {
      version: 1,
      schema: z.object({
        eventId: z.string(),
        eventName: z.string(),
        positionName: z.string(),
        citizenHandle: z.nullable(z.string()),
      }),
    },
    text: ({ eventName, positionName, citizenHandle }) => ({
      title: "Neue Bewerbung",
      body: `${citizenHandle ?? UNKNOWN_CITIZEN} für ${positionName} – ${eventName}`,
    }),
    link: eventLineupLink,
  }),

  /**
   * `comment` is the comment of the sign-up for an accepted invitation and the
   * comment of the decline for a declined one
   */
  [NotificationKind.EventInvitationAnswered]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Antwort auf Einladung",
      description:
        "Nur als Organisator oder Manager eines Events. Wenn jemand eine Einladung annimmt oder ablehnt.",
    },
    trigger: z.object({
      eventId: z.cuid(),
      citizenId: z.cuid(),
      answer: z.enum(EventInvitationAnswer),
      comment: participationTextSchema,
    }),
    payload: {
      version: 1,
      schema: z.object({
        eventId: z.string(),
        eventName: z.string(),
        citizenHandle: z.nullable(z.string()),
        answer: z.enum(EventInvitationAnswer),
        comment: z.nullable(z.string()),
      }),
    },
    text: ({ eventName, citizenHandle, answer, comment }) => {
      const handle = citizenHandle ?? UNKNOWN_CITIZEN;
      const withComment = (body: string) =>
        comment ? `${body} Kommentar: ${comment}` : body;

      switch (answer) {
        case EventInvitationAnswer.Accepted:
          return {
            title: "Einladung angenommen",
            body: withComment(
              `${handle} hat die Einladung angenommen – ${eventName}`,
            ),
          };

        case EventInvitationAnswer.Declined:
          return {
            title: "Einladung abgelehnt",
            body: withComment(
              `${handle} hat die Einladung abgelehnt – ${eventName}`,
            ),
          };

        default:
          throw new Error(
            `Unknown invitation answer: ${answer satisfies never}`,
          );
      }
    },
    link: eventParticipantsLink,
  }),

  [NotificationKind.EventApplicationCreated]: defineNotification({
    appId: AppId.Events,
    setting: {
      title: "Neue Teilnahmeanfrage",
      description:
        "Nur als Organisator oder Manager eines Events. Wenn jemand die Teilnahme anfragt.",
    },
    trigger: z.object({ applicationId: z.cuid2() }),
    payload: {
      version: 1,
      schema: z.object({
        eventId: z.string(),
        eventName: z.string(),
        citizenHandle: z.nullable(z.string()),
        comment: z.nullable(z.string()),
      }),
    },
    text: ({ eventName, citizenHandle, comment }) => {
      const body = `${citizenHandle ?? UNKNOWN_CITIZEN} möchte teilnehmen – ${eventName}`;

      return {
        title: "Neue Teilnahmeanfrage",
        body: comment ? `${body} Kommentar: ${comment}` : body,
      };
    },
    link: eventParticipantsLink,
  }),
};
