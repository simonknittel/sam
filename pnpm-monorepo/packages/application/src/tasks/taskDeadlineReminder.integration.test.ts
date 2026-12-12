import {
  prisma,
  TaskRewardType,
  TaskVisibility,
  type Prisma,
} from "@sam-monorepo/database";
import { NotificationKind } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { sendDueReminders } from "../reminders/reminderRegistry.js";
import { ReminderKey } from "../reminders/reminders.js";
import { taskDeadlineReminder } from "./taskDeadlineReminder.js";

const MILLISECONDS_PER_HOUR = 60 * 60 * 1000;

/** The reminder time of this expiry is `TEST_NOW` */
const LATEST_DUE_EXPIRY = new Date(
  TEST_NOW.getTime() + 24 * MILLISECONDS_PER_HOUR,
);

/** The reminder time of this expiry is one catch-up time (1 hour) ago */
const TOO_LATE_EXPIRY = new Date(
  LATEST_DUE_EXPIRY.getTime() - MILLISECONDS_PER_HOUR,
);

const createAssignedTask = async (
  expiresAt: Date,
  data: Partial<Prisma.TaskUncheckedCreateInput> = {},
) => {
  const assignee = await prisma.citizen.create({ data: {} });

  return prisma.task.create({
    data: {
      title: "Frachter eskortieren",
      visibility: TaskVisibility.GROUP,
      rewardType: TaskRewardType.TEXT,
      rewardTypeTextValue: "Ruhm und Ehre",
      expiresAt,
      assignments: { create: { citizenId: assignee.id } },
      ...data,
    },
  });
};

beforeEach(async () => {
  await truncateAllTables();
});

test("an open task with assignees is due from 24 hours before its expiry for the catch-up time", async () => {
  const atReminderTime = await createAssignedTask(LATEST_DUE_EXPIRY);
  const beforeTooLate = await createAssignedTask(
    new Date(TOO_LATE_EXPIRY.getTime() + 1),
  );
  // The reminder of the former expiry went out
  const withMovedExpiry = await createAssignedTask(LATEST_DUE_EXPIRY, {
    sentReminders: {
      create: {
        reminderKey: ReminderKey.TaskDeadline,
        occurrenceKey: TOO_LATE_EXPIRY.toISOString(),
      },
    },
  });
  await createAssignedTask(new Date(LATEST_DUE_EXPIRY.getTime() + 1));
  await createAssignedTask(TOO_LATE_EXPIRY);
  await createAssignedTask(LATEST_DUE_EXPIRY, {
    sentReminders: {
      create: {
        reminderKey: ReminderKey.TaskDeadline,
        occurrenceKey: LATEST_DUE_EXPIRY.toISOString(),
      },
    },
  });
  await createAssignedTask(LATEST_DUE_EXPIRY, { completedAt: TEST_NOW });
  await createAssignedTask(LATEST_DUE_EXPIRY, { cancelledAt: TEST_NOW });
  await createAssignedTask(LATEST_DUE_EXPIRY, { deletedAt: TEST_NOW });
  await createAssignedTask(LATEST_DUE_EXPIRY, { assignments: undefined });
  const { context, notifications } = createTestApplicationContext();

  await expect(
    sendDueReminders(context, taskDeadlineReminder),
  ).resolves.toEqual({
    dueReminderCount: 3,
    sentReminderCount: 3,
    failedReminderCount: 0,
  });
  expect(notifications).toHaveLength(3);
  expect(notifications).toEqual(
    expect.arrayContaining(
      [atReminderTime, beforeTooLate, withMovedExpiry].map((task) => ({
        type: NotificationKind.TaskDeadlineReminder,
        payload: { taskId: task.id },
      })),
    ),
  );
});
