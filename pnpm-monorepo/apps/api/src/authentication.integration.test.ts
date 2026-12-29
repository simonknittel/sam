import { ForbiddenError } from "@sam-monorepo/api-contract";
import type { ApiClient } from "@sam-monorepo/api-contract/client";
import { listOwnOpenTasksRoute } from "@sam-monorepo/api-contract/routes";
import { prisma } from "@sam-monorepo/database";
import { UserRole } from "@sam-monorepo/database/browser";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import {
  createSession,
  startApi,
  TEST_NOW,
  truncateAllTables,
  type TestApi,
} from "../test/apiHarness.js";

const ADMIN = {
  role: UserRole.ADMIN,
  discordTwoFactorEnabled: true,
} as const;

let api: TestApi;

beforeAll(async () => {
  api = await startApi();
});

afterAll(async () => {
  await api.server.close();
});

beforeEach(async () => {
  await truncateAllTables();
});

const listOwnOpenTasks = (client: ApiClient) =>
  client.request(listOwnOpenTasksRoute, {});

test("refuses a request without a valid credential of the host or of the user", async () => {
  const { sessionToken } = await createSession("member", {
    permissionStrings: ["task;read"],
  });
  const expired = await createSession("expired", {
    permissionStrings: ["task;read"],
    expires: TEST_NOW,
  });
  const banned = await createSession("banned", {
    permissionStrings: ["task;read"],
    user: { bannedAt: TEST_NOW },
  });

  for (const client of [
    api.createClient({ sessionToken, serviceCredential: "wrong" }),
    api.createClient({ sessionToken, serviceCredential: "" }),
    api.createClient({}),
    api.createClient({ sessionToken: "unknown" }),
    api.createClient({ sessionToken: expired.sessionToken }),
    api.createClient({ sessionToken: banned.sessionToken }),
  ])
    await expect(listOwnOpenTasks(client)).rejects.toMatchObject({
      name: "ApiRequestError",
      status: 401,
    });

  await expect(
    listOwnOpenTasks(api.createClient({ sessionToken })),
  ).resolves.toEqual({ tasks: [] });
});

test("refuses a user without the clearance of the app", async () => {
  const unconfirmed = await createSession("unconfirmed", {
    permissionStrings: ["task;read"],
    user: { emailVerified: null },
  });
  const withoutTwoFactor = await createSession("without-two-factor", {
    permissionStrings: ["task;read"],
    user: { ...ADMIN, discordTwoFactorEnabled: false },
  });

  for (const { sessionToken } of [unconfirmed, withoutTwoFactor])
    await expect(
      listOwnOpenTasks(api.createClient({ sessionToken })),
    ).rejects.toBeInstanceOf(ForbiddenError);
});

test("applies a changed role to the next request", async () => {
  const { citizenId, sessionToken } = await createSession("member", {
    permissionStrings: ["task;read"],
  });
  const client = api.createClient({ sessionToken });
  await listOwnOpenTasks(client);

  await prisma.roleAssignment.deleteMany({ where: { citizenId } });

  await expect(listOwnOpenTasks(client)).rejects.toBeInstanceOf(ForbiddenError);
});

test("applies admin mode only to an admin who enabled it", async () => {
  const admin = await createSession("admin", { user: ADMIN });
  const member = await createSession("member");

  await expect(
    listOwnOpenTasks(
      api.createClient({ sessionToken: admin.sessionToken, adminMode: true }),
    ),
  ).resolves.toEqual({ tasks: [] });

  for (const client of [
    api.createClient({ sessionToken: admin.sessionToken }),
    api.createClient({ sessionToken: member.sessionToken, adminMode: true }),
  ])
    await expect(listOwnOpenTasks(client)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
});

test("only an admin can assume a user, and then has only the permissions of the user", async () => {
  const admin = await createSession("admin", {
    permissionStrings: ["task;read"],
    user: ADMIN,
  });
  const secondAdmin = await createSession("second-admin", { user: ADMIN });
  const member = await createSession("member");
  const reader = await createSession("reader", {
    permissionStrings: ["task;read"],
  });

  // Admin mode has no effect during an assume, also for an assumed admin
  for (const assumedUserId of [member.userId, secondAdmin.userId])
    await expect(
      listOwnOpenTasks(
        api.createClient({
          sessionToken: admin.sessionToken,
          adminMode: true,
          assumedUserId,
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);

  await expect(
    listOwnOpenTasks(
      api.createClient({
        sessionToken: member.sessionToken,
        assumedUserId: reader.userId,
      }),
    ),
  ).rejects.toBeInstanceOf(ForbiddenError);

  await expect(
    listOwnOpenTasks(
      api.createClient({
        sessionToken: admin.sessionToken,
        assumedUserId: reader.userId,
      }),
    ),
  ).resolves.toEqual({ tasks: [] });
});
