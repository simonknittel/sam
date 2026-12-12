import { prisma } from "@sam-monorepo/database";
import { NotificationKind } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { sendDueReminders } from "../reminders/reminderRegistry.js";
import { penaltyEntryExpiryReminder } from "./penaltyEntryExpiryReminder.js";

/** One catch-up time (1 hour) before `TEST_NOW` */
const TOO_LATE_EXPIRY = TEST_NOW.getTime() - 60 * 60 * 1000;

const createPenaltyEntry = async (
  expiresAt: number | null,
  deletedAt: Date | null = null,
) => {
  const citizen = await prisma.citizen.create({ data: {} });

  return prisma.penaltyEntry.create({
    data: {
      citizenId: citizen.id,
      points: 3,
      reason: "Test",
      expiresAt: expiresAt === null ? null : new Date(expiresAt),
      deletedAt,
    },
  });
};

beforeEach(async () => {
  await truncateAllTables();
});

test("an entry is due after its expiry for the catch-up time", async () => {
  const beforeTooLate = await createPenaltyEntry(TOO_LATE_EXPIRY + 1);
  const beforeNow = await createPenaltyEntry(TEST_NOW.getTime() - 1);
  await createPenaltyEntry(TOO_LATE_EXPIRY);
  // The entry still counts now
  await createPenaltyEntry(TEST_NOW.getTime());
  await createPenaltyEntry(null);
  await createPenaltyEntry(TEST_NOW.getTime() - 1, TEST_NOW);
  const { context, notifications } = createTestApplicationContext();

  await expect(
    sendDueReminders(context, penaltyEntryExpiryReminder),
  ).resolves.toEqual({
    dueReminderCount: 2,
    sentReminderCount: 2,
    failedReminderCount: 0,
  });
  expect(notifications).toHaveLength(2);
  expect(notifications).toEqual(
    expect.arrayContaining(
      [beforeTooLate, beforeNow].map((penaltyEntry) => ({
        type: NotificationKind.PenaltyEntryExpired,
        payload: { penaltyEntryId: penaltyEntry.id },
      })),
    ),
  );
});
