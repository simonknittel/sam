import { prisma } from "@sam-monorepo/database";
import { beforeEach, describe, expect, test } from "vitest";
import { createTestApplicationContext } from "../../../test/applicationContext.js";
import { createCitizenWithPermissions } from "../../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../../test/database.js";
import { findRoleAddedRecipient } from "./roleAdded.js";

beforeEach(async () => {
  await truncateAllTables();
});

describe("findRoleAddedRecipient", () => {
  test("a citizen who can read the added role gets the notification, a citizen who can read only a different role does not", async () => {
    const addedRole = await prisma.role.create({
      data: { name: "Added role" },
    });
    const differentRole = await prisma.role.create({
      data: { name: "Different role" },
    });
    const reader = await createCitizenWithPermissions("reader", [
      "login;manage",
      `otherRole;read;roleId=${addedRole.id}`,
    ]);
    const readerOfDifferentRole = await createCitizenWithPermissions(
      "reader-of-different-role",
      ["login;manage", `otherRole;read;roleId=${differentRole.id}`],
    );
    const { context } = createTestApplicationContext();

    await expect(
      findRoleAddedRecipient(context, {
        citizenId: reader.id,
        roleId: addedRole.id,
      }),
    ).resolves.toEqual({
      role: { id: addedRole.id, name: addedRole.name },
      recipients: [{ citizenId: reader.id }],
    });
    await expect(
      findRoleAddedRecipient(context, {
        citizenId: readerOfDifferentRole.id,
        roleId: addedRole.id,
      }),
    ).resolves.toEqual({
      role: { id: addedRole.id, name: addedRole.name },
      recipients: [],
    });
  });
});
