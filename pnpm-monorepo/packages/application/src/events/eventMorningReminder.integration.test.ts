import { prisma } from "@sam-monorepo/database";
import { EventSource } from "@sam-monorepo/database/client";
import { NotificationKind } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import { createTestApplicationContext } from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { sendDueReminders } from "../reminders/reminderRegistry.js";
import { eventMorningReminder } from "./eventMorningReminder.js";

/** 2026-11-02 07:30 in Europe/Berlin (UTC+1) */
const REMINDER_TIME = new Date("2026-11-02T07:30:00+01:00");

enum Participation {
  Active = "active",
  Cancelled = "cancelled",
  None = "none",
}

const createEvent = async (
  startTime: string,
  participation: Participation,
  deletedAt: Date | null = null,
) => {
  const citizen = await prisma.citizen.create({ data: {} });

  return prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Einsatz",
      startTime: new Date(startTime),
      deletedAt,
      participants:
        participation === Participation.None
          ? undefined
          : {
              create: {
                source: EventSource.APP,
                citizenId: citizen.id,
                cancelledAt:
                  participation === Participation.Cancelled
                    ? REMINDER_TIME
                    : null,
              },
            },
    },
  });
};

const sendAt = async (now: string) => {
  const { context, notifications } = createTestApplicationContext({
    now: new Date(now),
  });

  const output = await sendDueReminders(context, eventMorningReminder);

  return { output, notifications };
};

beforeEach(async () => {
  await truncateAllTables();
});

test("the run at 07:30 requests one reminder for each event of the participants from 07:30 until 07:29 of the next day", async () => {
  const atReminderTime = await createEvent(
    "2026-11-02T07:30:00+01:00",
    Participation.Active,
  );
  const inTheEvening = await createEvent(
    "2026-11-02T20:00:00+01:00",
    Participation.Active,
  );
  const beforeNextReminderTime = await createEvent(
    "2026-11-03T07:29:00+01:00",
    Participation.Active,
  );
  await createEvent("2026-11-02T07:29:00+01:00", Participation.Active);
  await createEvent("2026-11-03T07:30:00+01:00", Participation.Active);
  await createEvent(
    "2026-11-02T20:00:00+01:00",
    Participation.Active,
    REMINDER_TIME,
  );
  await createEvent("2026-11-02T20:00:00+01:00", Participation.Cancelled);
  await createEvent("2026-11-02T20:00:00+01:00", Participation.None);

  const { output, notifications } = await sendAt("2026-11-02T07:30:00+01:00");

  expect(output).toEqual({
    dueReminderCount: 3,
    sentReminderCount: 3,
    failedReminderCount: 0,
  });
  expect(notifications).toHaveLength(3);
  expect(notifications).toEqual(
    expect.arrayContaining(
      [atReminderTime, inTheEvening, beforeNextReminderTime].map((event) => ({
        type: NotificationKind.EventMorningReminder,
        payload: { eventId: event.id },
      })),
    ),
  );
});

test("a run of the catch-up time reminds of the events that did not start yet, and the other runs of the day of none", async () => {
  await createEvent("2026-11-02T07:40:00+01:00", Participation.Active);
  const inTheEvening = await createEvent(
    "2026-11-02T20:00:00+01:00",
    Participation.Active,
  );

  expect((await sendAt("2026-11-02T07:15:00+01:00")).notifications).toEqual([]);
  expect((await sendAt("2026-11-02T07:45:00+01:00")).notifications).toEqual([
    {
      type: NotificationKind.EventMorningReminder,
      payload: { eventId: inTheEvening.id },
    },
  ]);

  await createEvent("2026-11-02T21:00:00+01:00", Participation.Active);
  expect((await sendAt("2026-11-02T08:30:00+01:00")).notifications).toEqual([]);
});
