import { prisma } from "@sam-monorepo/database";
import { EventSource } from "@sam-monorepo/database/client";
import { NotificationKind } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { sendDueReminders } from "../reminders/reminderRegistry.js";
import { eventStartingReminder } from "./eventStartingReminder.js";

/** One run interval (15 minutes) and the tolerance of a late run (1 minute) */
const LATEST_DUE_START = TEST_NOW.getTime() + 16 * 60 * 1000;

const createEvent = (startTime: number, deletedAt: Date | null = null) =>
  prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Einsatz",
      startTime: new Date(startTime),
      deletedAt,
    },
  });

beforeEach(async () => {
  await truncateAllTables();
});

test("an event is due from one run interval before its start until its start", async () => {
  const atStart = await createEvent(TEST_NOW.getTime());
  const atLatestDueStart = await createEvent(LATEST_DUE_START);
  await createEvent(TEST_NOW.getTime() - 1);
  await createEvent(LATEST_DUE_START + 1);
  await createEvent(TEST_NOW.getTime(), TEST_NOW);
  const { context, notifications } = createTestApplicationContext();

  await sendDueReminders(context, eventStartingReminder);

  expect(notifications).toHaveLength(2);
  expect(notifications).toEqual(
    expect.arrayContaining(
      [atStart, atLatestDueStart].map((event) => ({
        type: NotificationKind.EventStarting,
        payload: { eventId: event.id },
      })),
    ),
  );
});
