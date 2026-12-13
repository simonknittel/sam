import {
  EventSource,
  prisma,
  TaskRewardType,
  TaskVisibility,
} from "@sam-monorepo/database";
import { readFile } from "node:fs/promises";
import { beforeEach, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import {
  CLEARED_USER,
  createCitizenWithPermissions,
} from "../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../test/database.js";
import { eventStartingReminder } from "../events/eventStartingReminder.js";
import { sendDueFleetUpdateReminder } from "../fleet/sendDueFleetUpdateReminder.js";
import { penaltyEntryExpiryReminder } from "../penaltyPoints/penaltyEntryExpiryReminder.js";
import { taskDeadlineReminder } from "../tasks/taskDeadlineReminder.js";
import { SCHEDULED_REMINDERS, sendDueReminders } from "./reminderRegistry.js";
import { ReminderKey, type ScheduledReminder } from "./reminders.js";

const MILLISECONDS_PER_MINUTE = 60 * 1000;
const MILLISECONDS_PER_HOUR = 60 * MILLISECONDS_PER_MINUTE;
const MILLISECONDS_PER_DAY = 24 * MILLISECONDS_PER_HOUR;

const SENT_REMINDERS_MIGRATION = new URL(
  "../../../database/prisma/migrations/20261212221000_sent_reminders/migration.sql",
  import.meta.url,
);

/** Runs the statements one by one, like `prisma migrate deploy` */
const runSentRemindersMigration = async () => {
  const sql = await readFile(SENT_REMINDERS_MIGRATION, "utf8");
  const statements = sql
    .split(/;\s*$/m)
    .map((statement) => statement.trim())
    .filter((statement) =>
      statement.split("\n").some((line) => !line.startsWith("--")),
    );

  for (const statement of statements) await prisma.$executeRawUnsafe(statement);
};

/** Its reminder time (24 hours before the expiry) is `reminderTime` */
const createAssignedTask = async (reminderTime: Date) => {
  const assignee = await prisma.citizen.create({ data: {} });

  return prisma.task.create({
    data: {
      title: "Frachter eskortieren",
      visibility: TaskVisibility.GROUP,
      rewardType: TaskRewardType.TEXT,
      rewardTypeTextValue: "Ruhm und Ehre",
      expiresAt: new Date(reminderTime.getTime() + MILLISECONDS_PER_DAY),
      assignments: { create: { citizenId: assignee.id } },
    },
  });
};

beforeEach(async () => {
  await truncateAllTables();
});

test("a due reminder goes out once over two overlapping runs", async () => {
  await createAssignedTask(TEST_NOW);
  const runs = [createTestApplicationContext(), createTestApplicationContext()];

  await Promise.all(
    runs.map(({ context }) => sendDueReminders(context, taskDeadlineReminder)),
  );
  const nextRun = createTestApplicationContext({
    now: new Date(TEST_NOW.getTime() + 15 * MILLISECONDS_PER_MINUTE),
  });
  await sendDueReminders(nextRun.context, taskDeadlineReminder);

  expect(
    [...runs, nextRun].flatMap(({ notifications }) => notifications),
  ).toHaveLength(1);
  expect(await prisma.sentReminder.count()).toBe(1);
});

test("the next run sends a reminder whose trigger failed", async () => {
  await createAssignedTask(TEST_NOW);
  const { context: failingContext } = createTestApplicationContext({
    notifications: {
      trigger: async () => {
        throw new Error("EventBridge is not available");
      },
    },
  });

  await expect(
    sendDueReminders(failingContext, taskDeadlineReminder),
  ).resolves.toEqual({
    sentReminderCount: 0,
    failedReminderCount: 1,
  });
  expect(await prisma.sentReminder.count()).toBe(0);

  const { context, notifications } = createTestApplicationContext({
    now: new Date(TEST_NOW.getTime() + 15 * MILLISECONDS_PER_MINUTE),
  });
  await sendDueReminders(context, taskDeadlineReminder);

  expect(notifications).toHaveLength(1);
});

/**
 * The migration marks the reminders whose time passed before the real time
 * of the database. The items are about one day older, thus each job finds
 * them due at their reminder time. A sent reminder with the occurrence key of
 * the job stops the trigger.
 */
test("the backfill of the migration marks the passed reminders with the occurrence keys of the jobs", async () => {
  const reminderTime = new Date(Date.now() - MILLISECONDS_PER_DAY);
  const participant = await prisma.citizen.create({ data: {} });
  await createAssignedTask(reminderTime);
  await prisma.penaltyEntry.create({
    data: {
      citizenId: participant.id,
      points: 3,
      expiresAt: new Date(reminderTime.getTime() - MILLISECONDS_PER_MINUTE),
    },
  });
  await prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Einsatz",
      startTime: new Date(
        reminderTime.getTime() + 10 * MILLISECONDS_PER_MINUTE,
      ),
      participants: {
        create: { source: EventSource.APP, citizenId: participant.id },
      },
    },
  });
  // 07:30 in Europe/Berlin of 2026-11-10 (UTC+1) is the reminder time of its
  // last day
  await prisma.profitDistributionCycle.create({
    data: {
      title: "Q3",
      collectionEndsAt: new Date("2026-11-01T12:00:00Z"),
      collectionEndedAt: new Date("2026-11-01T12:00:00Z"),
      payoutStartedAt: new Date("2026-11-01T12:00:00Z"),
      payoutEndsAt: new Date("2026-11-10"),
    },
  });
  // Its morning reminder is at 07:30 in Europe/Berlin of the same day
  await prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Abendeinsatz",
      startTime: new Date("2026-11-10T20:00:00+01:00"),
      participants: {
        create: { source: EventSource.APP, citizenId: participant.id },
      },
    },
  });
  const createRunContext = (reminder: ScheduledReminder) =>
    createTestApplicationContext({
      now:
        reminder.key === ReminderKey.EventMorning ||
        reminder.key === ReminderKey.SincomePayout
          ? new Date("2026-11-10T07:30:00+01:00")
          : reminderTime,
    });

  expect(
    await Promise.all(
      SCHEDULED_REMINDERS.map(async (reminder) => {
        const { context } = createRunContext(reminder);

        return [
          reminder.key,
          (await reminder.findDue(context, context.now())).length,
        ];
      }),
    ),
  ).toEqual(SCHEDULED_REMINDERS.map(({ key }) => [key, 1]));

  await runSentRemindersMigration();

  const runs = SCHEDULED_REMINDERS.map((reminder) => ({
    reminder,
    ...createRunContext(reminder),
  }));
  await Promise.all(
    runs.map(({ reminder, context }) => sendDueReminders(context, reminder)),
  );

  expect(runs.flatMap(({ notifications }) => notifications)).toEqual([]);
});

test("the backfill of the migration does not mark the reminders that the old jobs could still send", async () => {
  const now = Date.now();
  const citizen = await prisma.citizen.create({ data: {} });
  // The old job sent it in the first run up to 15 minutes after the expiry
  await prisma.penaltyEntry.create({
    data: {
      citizenId: citizen.id,
      points: 3,
      expiresAt: new Date(now - 5 * MILLISECONDS_PER_MINUTE),
    },
  });
  // The old job sent it in the last run up to 15 minutes before the start
  await prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Einsatz",
      startTime: new Date(now + 10 * MILLISECONDS_PER_MINUTE),
    },
  });
  const taskReminderTime = new Date(now + 5 * MILLISECONDS_PER_MINUTE);
  await createAssignedTask(taskReminderTime);

  await runSentRemindersMigration();

  const runs = [
    { reminder: penaltyEntryExpiryReminder, now: new Date(now) },
    { reminder: eventStartingReminder, now: new Date(now) },
    { reminder: taskDeadlineReminder, now: taskReminderTime },
  ].map(({ reminder, now: runNow }) => ({
    reminder,
    ...createTestApplicationContext({ now: runNow }),
  }));
  await Promise.all(
    runs.map(({ reminder, context }) => sendDueReminders(context, reminder)),
  );

  expect(runs.map(({ notifications }) => notifications.length)).toEqual([
    1, 1, 1,
  ]);
});

test("the backfill of the migration marks a fleet update reminder only after the last change", async () => {
  const fiveMonthsAgo = new Date(Date.now() - 150 * MILLISECONDS_PER_DAY);
  const createCitizen = (handle: string) =>
    createCitizenWithPermissions(handle, ["login;manage", "ship;manage"], [], {
      ...CLEARED_USER,
      welcomedAt: fiveMonthsAgo,
    });
  const reminded = await createCitizen("reminded");
  const notReminded = await createCitizen("not-reminded");
  await prisma.onSiteNotification.create({
    data: {
      citizenId: reminded.id,
      notificationType: "fleet_update_reminder",
      payload: {},
    },
  });

  await runSentRemindersMigration();

  const { context, notifications } = createTestApplicationContext({
    now: new Date(),
  });
  await sendDueFleetUpdateReminder(context, { citizenId: reminded.id });
  await sendDueFleetUpdateReminder(context, { citizenId: notReminded.id });

  expect(notifications).toEqual([
    expect.objectContaining({ payload: { citizenId: notReminded.id } }),
  ]);
});
