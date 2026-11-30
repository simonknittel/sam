import { prisma } from "@sam-monorepo/database";
import { beforeEach, describe, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import {
  createCitizenWithInheritedPermissions,
  createCitizenWithPermissions,
} from "../../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  findPenaltyEntryExpiredRecipient,
  findPenaltyEntryRecipient,
} from "./penaltyEntry.js";

const PERMISSION_STRINGS = ["login;manage", "ownPenaltyEntry;read"];

const createPenaltyEntry = (citizenId: string) =>
  prisma.penaltyEntry.create({
    data: { citizenId, points: 3, reason: "Test" },
  });

beforeEach(async () => {
  await truncateAllTables();
});

describe("findPenaltyEntryRecipient", () => {
  test("a citizen who can read the own penalty entries gets the notification, a citizen without the permission does not", async () => {
    const reader = await createCitizenWithPermissions(
      "reader",
      PERMISSION_STRINGS,
    );
    const nonReader = await createCitizenWithPermissions("non-reader", [
      "login;manage",
    ]);
    const [readerEntry, nonReaderEntry] = await Promise.all([
      createPenaltyEntry(reader.id),
      createPenaltyEntry(nonReader.id),
    ]);
    const { context } = createTestApplicationContext();

    await expect(
      findPenaltyEntryRecipient(context, { penaltyEntryId: readerEntry.id }),
    ).resolves.toEqual({
      penaltyEntry: { points: 3, reason: "Test" },
      recipients: [{ citizenId: reader.id }],
    });
    await expect(
      findPenaltyEntryRecipient(context, { penaltyEntryId: nonReaderEntry.id }),
    ).resolves.toEqual({
      penaltyEntry: { points: 3, reason: "Test" },
      recipients: [],
    });
  });
});

describe("findPenaltyEntryExpiredRecipient", () => {
  test("does not notify about an entry that was deleted before the delivery", async () => {
    const citizen = await createCitizenWithInheritedPermissions(
      "expired",
      PERMISSION_STRINGS,
    );
    const penaltyEntry = await createPenaltyEntry(citizen.id);
    const { context } = createTestApplicationContext();
    const input = { penaltyEntryId: penaltyEntry.id };

    expect(
      (await findPenaltyEntryExpiredRecipient(context, input))?.recipients,
    ).toEqual([{ citizenId: citizen.id }]);

    await prisma.penaltyEntry.update({
      where: { id: penaltyEntry.id },
      data: { deletedAt: TEST_NOW },
    });

    expect(await findPenaltyEntryExpiredRecipient(context, input)).toBeNull();
  });
});
