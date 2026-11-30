import { prisma } from "@sam-monorepo/database";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { ForbiddenError } from "../errors.js";
import { deleteCitizen } from "./deleteCitizen.js";

beforeEach(async () => {
  await truncateAllTables();
});

test("a reader without citizen;delete cannot delete a citizen, and the citizen keeps the login and its name", async () => {
  const [member, reader] = await Promise.all([
    prisma.citizen.create({
      data: { handle: "member", user: { create: { name: "Member" } } },
    }),
    prisma.citizen.create({ data: { handle: "reader" } }),
  ]);
  const actor = createTestActor({
    userId: "reader",
    citizen: { id: reader.id, handle: reader.handle },
    permissionStrings: ["citizen;read"],
  });
  const { context, auditEvents } = createTestApplicationContext();

  await expect(
    deleteCitizen(context, actor, { citizen_id: member.id }),
  ).rejects.toThrow(ForbiddenError);

  expect(
    await prisma.citizen.findUniqueOrThrow({
      where: { id: member.id },
      select: {
        deletedAt: true,
        userId: true,
        user: { select: { name: true } },
      },
    }),
  ).toEqual({
    deletedAt: null,
    userId: member.userId,
    user: { name: "Member" },
  });
  expect(member.userId).not.toBeNull();
  expect(auditEvents).toEqual([]);
});
