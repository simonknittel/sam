import { describe, expect, test } from "vitest";
import { WebPushUrgency } from "./notificationDefinition.js";
import {
  getNotificationContent,
  getWebPushDeliveryOptions,
  NOTIFICATION_DEFINITIONS,
  NOTIFICATION_KINDS_WITH_SETTING,
  parseOnSiteNotificationPayload,
  type NotificationContent,
} from "./notificationDefinitions.js";
import { NOTIFICATION_KINDS, NotificationKind } from "./notificationKind.js";

/** Valid for `z.cuid()` and `z.cuid2()` */
const CUID = "clhaw95yi0000jr08ybuvy137";

interface NotificationCase {
  readonly kind: NotificationKind;
  /** A trigger of the use cases */
  readonly trigger: unknown;
  /** A stored payload */
  readonly payload: unknown;
  readonly content: NotificationContent;
}

/** One case for each kind */
const CASES: readonly NotificationCase[] = [
  {
    kind: NotificationKind.EventCreated,
    trigger: { eventId: CUID, actorCitizenId: null },
    payload: { eventId: "event1", eventName: "Einsatz" },
    content: {
      title: "Neues Event",
      body: "Einsatz",
      url: "/app/events/event1",
    },
  },
  {
    kind: NotificationKind.EventUpdated,
    trigger: { eventId: CUID },
    payload: { eventId: "event1", eventName: "Einsatz" },
    content: {
      title: "Event aktualisiert",
      body: "Einsatz",
      url: "/app/events/event1",
    },
  },
  {
    kind: NotificationKind.EventRescheduled,
    trigger: { eventId: CUID, actorCitizenId: CUID },
    payload: {
      eventId: "event1",
      eventName: "Einsatz",
      startTime: "2026-11-04T19:00:00.000Z",
    },
    content: {
      title: "Event verschoben",
      body: "Einsatz beginnt jetzt am Mi., 04.11. um 20:00 Uhr.",
      url: "/app/events/event1",
    },
  },
  {
    kind: NotificationKind.EventDeleted,
    trigger: { eventId: CUID, actorCitizenId: CUID },
    payload: { eventName: "Einsatz" },
    content: { title: "Event gelöscht", body: "Einsatz", url: null },
  },
  {
    kind: NotificationKind.EventLineupEnabled,
    trigger: { eventId: CUID },
    payload: {
      eventId: "event1",
      eventName: "Einsatz",
      positionNames: ["Pilot", "Gunner"],
    },
    content: {
      title: "Aufstellung veröffentlicht",
      body: "Einsatz – Deine Posten: Pilot, Gunner",
      url: "/app/events/event1/lineup",
    },
  },
  {
    kind: NotificationKind.EventPositionAssigned,
    trigger: { positionId: CUID, citizenId: CUID },
    payload: { eventId: "event1", eventName: "Einsatz", positionName: "Pilot" },
    content: {
      title: "Posten zugeteilt",
      body: "Pilot – Einsatz",
      url: "/app/events/event1/lineup",
    },
  },
  {
    kind: NotificationKind.EventPositionUnassigned,
    trigger: {
      eventId: CUID,
      citizenId: CUID,
      positionId: null,
      positionName: "Pilot",
    },
    payload: { eventId: "event1", eventName: "Einsatz", positionName: "Pilot" },
    content: {
      title: "Nicht mehr eingeteilt",
      body: "Pilot – Einsatz",
      url: "/app/events/event1/lineup",
    },
  },
  {
    kind: NotificationKind.EventBriefingPublished,
    trigger: { eventId: CUID },
    payload: { eventId: "event1", eventName: "Einsatz" },
    content: {
      title: "Briefing veröffentlicht",
      body: "Einsatz",
      url: "/app/events/event1/briefing",
    },
  },
  {
    kind: NotificationKind.EventBriefingUpdated,
    trigger: { eventId: CUID, actorCitizenId: null },
    payload: { eventId: "event1", eventName: "Einsatz" },
    content: {
      title: "Briefing aktualisiert",
      body: "Einsatz",
      url: "/app/events/event1/briefing",
    },
  },
  {
    kind: NotificationKind.EventMorningReminder,
    trigger: { eventId: CUID },
    payload: {
      eventId: "event1",
      eventName: "Einsatz",
      startTime: "2026-11-04T19:00:00.000Z",
    },
    content: {
      title: "Event beginnt um 20:00 Uhr",
      body: "Einsatz",
      url: "/app/events/event1",
    },
  },
  {
    kind: NotificationKind.EventStarting,
    trigger: { eventId: CUID },
    payload: { eventId: "event1", eventName: "Einsatz" },
    content: {
      title: "Event beginnt in 15 Minuten",
      body: "Einsatz",
      url: "/app/events/event1",
    },
  },
  {
    kind: NotificationKind.EventParticipationAdded,
    trigger: { eventId: CUID, citizenId: CUID },
    payload: { eventId: "event1", eventName: "Einsatz" },
    content: {
      title: "Zum Event hinzugefügt",
      body: 'Du wurdest zum Event "Einsatz" hinzugefügt.',
      url: "/app/events/event1",
    },
  },
  {
    kind: NotificationKind.EventParticipationRemoved,
    trigger: { eventId: CUID, citizenId: CUID, reason: null },
    payload: { eventId: "event1", eventName: "Einsatz", reason: "Kein Platz" },
    content: {
      title: "Vom Event entfernt",
      body: 'Du wurdest vom Event "Einsatz" entfernt. Grund: Kein Platz',
      url: "/app/events/event1",
    },
  },
  {
    kind: NotificationKind.EventInvitationCreated,
    trigger: { invitationId: CUID },
    payload: {
      eventId: "event1",
      eventName: "Einsatz",
      invitationId: "invitation1",
      invitedByHandle: null,
      message: "Komm mit",
    },
    content: {
      title: "Einladung zum Event",
      body: 'Unbekannt hat dich zum Event "Einsatz" eingeladen. Nachricht: Komm mit',
      url: "/app/events/event1",
    },
  },
  {
    kind: NotificationKind.EventApplicationAnswered,
    trigger: {
      eventId: CUID,
      citizenId: CUID,
      answer: "approved",
      reason: null,
    },
    payload: {
      eventId: "event1",
      eventName: "Einsatz",
      answer: "declined",
      reason: "Voll",
    },
    content: {
      title: "Teilnahmeanfrage abgelehnt",
      body: 'Deine Teilnahmeanfrage für das Event "Einsatz" wurde abgelehnt. Grund: Voll',
      url: "/app/events/event1",
    },
  },
  {
    kind: NotificationKind.EventManagerAdded,
    trigger: { eventId: CUID, citizenId: CUID },
    payload: { eventId: "event1", eventName: "Einsatz" },
    content: {
      title: "Als Manager eingetragen",
      body: "Einsatz",
      url: "/app/events/event1",
    },
  },
  {
    kind: NotificationKind.EventParticipationChanged,
    trigger: { eventId: CUID, citizenId: CUID, change: "signed_up" },
    payload: {
      eventId: "event1",
      eventName: "Einsatz",
      citizenHandle: "Pilot42",
      change: "cancelled",
    },
    content: {
      title: "Abmeldung",
      body: "Pilot42 hat sich abgemeldet – Einsatz",
      url: "/app/events/event1/participants",
    },
  },
  {
    kind: NotificationKind.EventPositionVacated,
    trigger: { eventId: CUID, citizenId: CUID, positionNames: ["Pilot"] },
    payload: {
      eventId: "event1",
      eventName: "Einsatz",
      citizenHandle: null,
      positionNames: ["Pilot", "Gunner"],
    },
    content: {
      title: "Posten frei geworden",
      body: "Unbekannt hat sich abgemeldet. Frei: Pilot, Gunner – Einsatz",
      url: "/app/events/event1/lineup",
    },
  },
  {
    kind: NotificationKind.EventPositionApplicationCreated,
    trigger: { applicationId: CUID },
    payload: {
      eventId: "event1",
      eventName: "Einsatz",
      positionName: "Pilot",
      citizenHandle: "Pilot42",
    },
    content: {
      title: "Neue Bewerbung",
      body: "Pilot42 für Pilot – Einsatz",
      url: "/app/events/event1/lineup",
    },
  },
  {
    kind: NotificationKind.EventInvitationAnswered,
    trigger: {
      eventId: CUID,
      citizenId: CUID,
      answer: "declined",
      comment: null,
    },
    payload: {
      eventId: "event1",
      eventName: "Einsatz",
      citizenHandle: "Pilot42",
      answer: "accepted",
      comment: "Bin dabei",
    },
    content: {
      title: "Einladung angenommen",
      body: "Pilot42 hat die Einladung angenommen – Einsatz Kommentar: Bin dabei",
      url: "/app/events/event1/participants",
    },
  },
  {
    kind: NotificationKind.EventApplicationCreated,
    trigger: { applicationId: CUID },
    payload: {
      eventId: "event1",
      eventName: "Einsatz",
      citizenHandle: null,
      comment: null,
    },
    content: {
      title: "Neue Teilnahmeanfrage",
      body: "Unbekannt möchte teilnehmen – Einsatz",
      url: "/app/events/event1/participants",
    },
  },
  {
    kind: NotificationKind.FleetUpdateReminder,
    trigger: { citizenId: CUID },
    payload: {},
    content: {
      title: "Ist deine Flotte noch aktuell?",
      body: "Du hast deine Schiffe seit mindestens 4 Monaten nicht geändert. Prüfe sie unter „Meine Schiffe“.",
      url: "/app/fleet/my-ships",
    },
  },
  {
    kind: NotificationKind.RoleAdded,
    trigger: { citizenId: CUID, roleId: CUID },
    payload: { roleId: "role1", roleName: "Pilot" },
    content: {
      title: "Neue Rolle",
      body: "Dir wurde eine neue Rolle zugewiesen: Pilot",
      url: null,
    },
  },
  {
    kind: NotificationKind.RoleLevelIncreased,
    trigger: { citizenId: CUID, roleId: CUID },
    payload: { roleId: "role1", roleName: "Pilot", level: 2, maxLevel: 3 },
    content: {
      title: "Neues Level",
      body: "Pilot: 2 von 3 Level erreicht",
      url: null,
    },
  },
  {
    kind: NotificationKind.ManualNotification,
    trigger: { manualNotificationId: CUID },
    payload: { title: "Wartung", body: "Heute Abend" },
    content: { title: "Wartung", body: "Heute Abend", url: null },
  },
  {
    kind: NotificationKind.SilcTransactionCreated,
    trigger: { transactionIds: [CUID] },
    payload: {
      transactionId: "transaction1",
      value: 1500,
      description: "Bonus",
    },
    content: {
      title: "SILC-Transaktion erhalten",
      body: "+1.500 SILC - Bonus",
      url: null,
    },
  },
  {
    kind: NotificationKind.SincomePayoutStarted,
    trigger: { cycleId: CUID },
    payload: { cycleId: "cycle1", cycleTitle: "Q4" },
    content: {
      title: "SINcome-Auszahlung gestartet",
      body: "Die Auszahlungsphase für den Zeitraum Q4 wurde gestartet. Bitte stimme der Auszahlung zu.",
      url: "/app/sincome/cycle1",
    },
  },
  {
    kind: NotificationKind.SincomePayoutReminder,
    trigger: { cycleId: CUID },
    payload: {
      cycleId: "cycle1",
      cycleTitle: "Q4",
      payoutEndsAt: "2026-11-04T00:00:00.000Z",
    },
    content: {
      title: "SINcome: Zustimmung fehlt",
      body: "Letzter Tag der Auszahlungsphase für den Zeitraum Q4: Mi., 04.11.. Bitte stimme der Auszahlung zu.",
      url: "/app/sincome/cycle1",
    },
  },
  {
    kind: NotificationKind.SincomePayoutDisbursed,
    trigger: {
      cycleId: CUID,
      changes: [{ citizenId: CUID, attribute: "received", enabled: true }],
    },
    payload: { cycleId: "cycle1", cycleTitle: "Q4", auecAmount: 1234567 },
    content: {
      title: "SINcome-Auszahlung erhalten",
      body: "Für den Zeitraum Q4 hast du eine Auszahlung in Höhe von 1.234.567 aUEC erhalten.",
      url: "/app/sincome/cycle1",
    },
  },
  {
    kind: NotificationKind.Birthday,
    trigger: { citizenId: CUID },
    payload: {},
    content: {
      title: "Alles Gute zum Geburtstag!",
      body: "Wir wünschen dir einen schönen Tag.",
      url: null,
    },
  },
  {
    kind: NotificationKind.NewYear,
    trigger: { citizenId: CUID, year: 2027 },
    payload: { title: "Frohes neues Jahr!", body: "Auf 2957" },
    content: { title: "Frohes neues Jahr!", body: "Auf 2957", url: null },
  },
  {
    kind: NotificationKind.PenaltyEntryCreated,
    trigger: { penaltyEntryId: CUID },
    payload: { points: 3, reason: "Teamkill" },
    content: {
      title: "Strafpunkte erhalten",
      body: "Du hast 3 Strafpunkte erhalten für Teamkill",
      url: null,
    },
  },
  {
    kind: NotificationKind.PenaltyEntryExpired,
    trigger: { penaltyEntryId: CUID },
    payload: { points: 3, reason: null },
    content: {
      title: "Strafpunkte verfallen",
      body: "3 Strafpunkte sind verfallen.",
      url: null,
    },
  },
  {
    kind: NotificationKind.PenaltyEntryDeleted,
    trigger: { penaltyEntryId: CUID },
    payload: { points: 3, reason: "Teamkill" },
    content: {
      title: "Strafpunkte gelöscht",
      body: "3 Strafpunkte für Teamkill wurden gelöscht.",
      url: null,
    },
  },
  {
    kind: NotificationKind.TaskCreated,
    trigger: { taskIds: [CUID] },
    payload: { taskId: "task1", taskTitle: "Frachter eskortieren" },
    content: {
      title: "Neuer Task",
      body: "Frachter eskortieren",
      url: "/app/tasks/task1",
    },
  },
  {
    kind: NotificationKind.TaskAssignmentUpdated,
    trigger: { taskId: CUID },
    payload: { taskId: "task1", taskTitle: "Frachter eskortieren" },
    content: {
      title: "Neuer Task",
      body: "Dir wurde ein Task zugewiesen: Frachter eskortieren",
      url: "/app/tasks/task1",
    },
  },
  {
    kind: NotificationKind.TaskAccepted,
    trigger: { taskId: CUID, citizenId: CUID },
    payload: {
      taskId: "task1",
      taskTitle: "Frachter eskortieren",
      citizenHandle: "Pilot42",
    },
    content: {
      title: "Task angenommen",
      body: 'Pilot42 hat "Frachter eskortieren" angenommen',
      url: "/app/tasks/task1",
    },
  },
  {
    kind: NotificationKind.TaskDeadlineReminder,
    trigger: { taskId: CUID },
    payload: {
      taskId: "task1",
      taskTitle: "Frachter eskortieren",
      expiresAt: "2026-11-04T19:00:00.000Z",
    },
    content: {
      title: "Task läuft am Mi., 04.11. um 20:00 Uhr ab",
      body: "Frachter eskortieren",
      url: "/app/tasks/task1",
    },
  },
  {
    kind: NotificationKind.TaskCompleted,
    trigger: { taskId: CUID },
    payload: {
      taskId: "task1",
      taskTitle: "Frachter eskortieren",
      citizenHandle: "Pilot42",
      completionCount: 2,
      repeatable: 3,
    },
    content: {
      title: "Task erfüllt (2 von 3)",
      body: 'Pilot42 hat eine Erfüllung von "Frachter eskortieren" bestätigt',
      url: "/app/tasks/task1",
    },
  },
  {
    kind: NotificationKind.TaskCancelled,
    trigger: { taskId: CUID },
    payload: { taskId: "task1", taskTitle: "Frachter eskortieren" },
    content: {
      title: "Task abgebrochen",
      body: "Frachter eskortieren",
      url: "/app/tasks/task1",
    },
  },
  {
    kind: NotificationKind.TaskDeleted,
    trigger: { taskId: CUID },
    payload: { taskTitle: "Frachter eskortieren" },
    content: {
      title: "Task gelöscht",
      body: "Frachter eskortieren",
      url: null,
    },
  },
  {
    kind: NotificationKind.WikiPageReported,
    trigger: { reportId: CUID },
    payload: {
      reportId: "report1",
      pageTitle: "Handbuch",
      uploadFileName: "bild.png",
      reportedByHandle: "Pilot42",
    },
    content: {
      title: "Neue Meldung im Wiki",
      body: 'Pilot42 hat den Dateianhang "bild.png" auf der Seite "Handbuch" gemeldet',
      url: "/app/wiki/reports",
    },
  },
  {
    kind: NotificationKind.WikiCitizenMentioned,
    trigger: { mentionId: CUID },
    payload: {
      pageId: "page1",
      pageTitle: "Briefing",
      mentionedByHandle: "Pilot42",
      eventId: "event1",
    },
    content: {
      title: "Du wurdest im Wiki erwähnt",
      body: 'Pilot42 hat dich auf der Seite "Briefing" erwähnt',
      url: "/app/events/event1/briefing/page1",
    },
  },
  {
    kind: NotificationKind.Welcome,
    trigger: { citizenId: CUID },
    payload: { title: "Willkommen an Bord!", body: "Schön, dass du da bist." },
    content: {
      title: "Willkommen an Bord!",
      body: "Schön, dass du da bist.",
      url: "/app/dashboard?erste-schritte=1",
    },
  },
];

test("each kind has one definition and one case", () => {
  expect(new Set(NOTIFICATION_KINDS).size).toBe(NOTIFICATION_KINDS.length);
  expect(Object.keys(NOTIFICATION_DEFINITIONS)).toEqual(NOTIFICATION_KINDS);
  expect(CASES.map(({ kind }) => kind)).toEqual(NOTIFICATION_KINDS);
});

test("the settings page lists each setting under an app", () => {
  expect(
    NOTIFICATION_KINDS_WITH_SETTING.filter(
      (kind) => NOTIFICATION_DEFINITIONS[kind].appId === null,
    ),
  ).toEqual([]);
});

describe.each(CASES)("$kind", ({ kind, trigger, payload, content }) => {
  test("accepts the trigger of the use cases", () => {
    expect(
      NOTIFICATION_DEFINITIONS[kind].trigger.safeParse(trigger).success,
    ).toBe(true);
  });

  test("gives the text and the link of a stored payload", () => {
    const parsed = parseOnSiteNotificationPayload({
      notificationType: kind,
      payload,
      payloadVersion: 1,
    });
    if (!parsed) throw new Error("The payload does not agree with the schema");

    expect(getNotificationContent(parsed)).toEqual(content);
  });
});

test("an unknown type, an unknown version and an invalid payload give no rendering", () => {
  expect(
    parseOnSiteNotificationPayload({
      notificationType: "unknown",
      payload: {},
      payloadVersion: 1,
    }),
  ).toBeNull();
  expect(
    parseOnSiteNotificationPayload({
      notificationType: NotificationKind.TaskDeleted,
      payload: { taskTitle: "Frachter eskortieren" },
      payloadVersion: 2,
    }),
  ).toBeNull();
  expect(
    parseOnSiteNotificationPayload({
      notificationType: NotificationKind.TaskDeleted,
      payload: {},
      payloadVersion: 1,
    }),
  ).toBeNull();
});

describe("the web push delivery", () => {
  const now = new Date("2026-11-04T12:00:00.000Z");

  test("a reminder lives until its date", () => {
    expect(
      getWebPushDeliveryOptions(
        {
          notificationType: NotificationKind.EventMorningReminder,
          payload: {
            eventId: "event1",
            eventName: "Einsatz",
            startTime: "2026-11-04T19:00:00.000Z",
          },
        },
        now,
      ),
    ).toEqual({
      expiresAt: new Date("2026-11-04T19:00:00.000Z"),
      urgency: null,
    });
    expect(
      getWebPushDeliveryOptions(
        {
          notificationType: NotificationKind.SincomePayoutReminder,
          payload: {
            cycleId: "cycle1",
            cycleTitle: "Q4",
            payoutEndsAt: "2026-11-04T00:00:00.000Z",
          },
        },
        now,
      ),
    ).toEqual({
      // The start of the next day in Europe/Berlin
      expiresAt: new Date("2026-11-04T23:00:00.000Z"),
      urgency: null,
    });
  });

  test("the start of an event lives for one run interval and is urgent", () => {
    expect(
      getWebPushDeliveryOptions(
        {
          notificationType: NotificationKind.EventStarting,
          payload: { eventId: "event1", eventName: "Einsatz" },
        },
        now,
      ),
    ).toEqual({
      expiresAt: new Date("2026-11-04T12:15:00.000Z"),
      urgency: WebPushUrgency.High,
    });
  });

  test("the other kinds live for one day", () => {
    expect(
      getWebPushDeliveryOptions(
        {
          notificationType: NotificationKind.TaskDeleted,
          payload: { taskTitle: "Frachter eskortieren" },
        },
        now,
      ),
    ).toEqual({
      expiresAt: new Date("2026-11-05T12:00:00.000Z"),
      urgency: null,
    });
  });
});
