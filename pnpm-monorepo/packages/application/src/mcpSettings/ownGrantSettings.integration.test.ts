import { prisma } from "@sam-monorepo/database";
import { getSettingFamilyKey, SettingFamily } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { NotFoundError } from "../errors.js";
import {
  saveHostCheckedSettingInputSchema,
  saveSetting,
} from "../settings/saveSetting.js";
import { renameOwnGrant } from "./renameOwnGrant.js";

let ownerId: string;
let otherUserId: string;

const createGrant = (userId: string, revokedAt: Date | null = null) =>
  prisma.oAuthGrant.create({
    data: {
      userId,
      clientId: "https://client.example.com/metadata",
      clientName: "Client",
      redirectHost: "client.example.com",
      scope: "mcp",
      resource: "https://sam.example.com/api/mcp",
      revokedAt,
    },
  });

const createOwnerActor = () =>
  createTestActor({ userId: ownerId, permissionStrings: ["mcp;use"] });

beforeEach(async () => {
  await truncateAllTables();
  ({ id: ownerId } = await prisma.user.create({ data: {} }));
  ({ id: otherUserId } = await prisma.user.create({ data: {} }));
});

test("a grant of a different user and a revoked grant do not exist for the user", async () => {
  const grants = [
    await createGrant(otherUserId),
    await createGrant(ownerId, TEST_NOW),
  ];
  const { context, auditEvents } = createTestApplicationContext();

  for (const grant of grants) {
    await expect(
      renameOwnGrant(context, createOwnerActor(), {
        grant_id: grant.id,
        custom_name: "Laptop",
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      saveSetting(
        context,
        createOwnerActor(),
        saveHostCheckedSettingInputSchema.parse({
          key: getSettingFamilyKey(SettingFamily.McpTool, "delete_ship"),
          value: false,
          oauth_grant_id: grant.id,
        }),
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  }

  expect(
    await prisma.oAuthGrant.count({ where: { customName: { not: null } } }),
  ).toBe(0);
  expect(await prisma.setting.count()).toBe(0);
  expect(auditEvents).toEqual([]);
});
