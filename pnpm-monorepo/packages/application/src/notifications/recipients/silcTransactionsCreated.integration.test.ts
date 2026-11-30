import { prisma } from "@sam-monorepo/database";
import { beforeEach, describe, expect, test } from "vitest";
import { createTestApplicationContext } from "../../../test/applicationContext.js";
import { createCitizenWithPermissions } from "../../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../../test/database.js";
import { findSilcTransactionRecipients } from "./silcTransactionsCreated.js";

const createTransaction = (receiverId: string) =>
  prisma.silcTransaction.create({
    data: { receiverId, value: 100, description: "Test" },
  });

beforeEach(async () => {
  await truncateAllTables();
});

describe("findSilcTransactionRecipients", () => {
  test("a receiver who can read the own transactions gets the notification, a receiver without the permission does not", async () => {
    const reader = await createCitizenWithPermissions("reader", [
      "login;manage",
      "silcTransactionOfCurrentCitizen;read",
    ]);
    const nonReader = await createCitizenWithPermissions("non-reader", [
      "login;manage",
    ]);
    const [readerTransaction, nonReaderTransaction] = await Promise.all([
      createTransaction(reader.id),
      createTransaction(nonReader.id),
    ]);
    const { context } = createTestApplicationContext();

    await expect(
      findSilcTransactionRecipients(context, {
        transactionIds: [readerTransaction.id, nonReaderTransaction.id],
      }),
    ).resolves.toEqual([
      {
        citizenId: reader.id,
        transactionId: readerTransaction.id,
        value: 100,
        description: "Test",
      },
    ]);
  });
});
