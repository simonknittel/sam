import { ForbiddenError, NotFoundError } from "@sam-monorepo/api-contract";
import {
  listOwnGrantsRoute,
  renameOwnGrantRoute,
  revokeOwnGrantRoute,
  setOwnGrantAdminModeRoute,
  setOwnGrantToolGroupRoute,
  setOwnGrantToolRoute,
} from "@sam-monorepo/api-contract/routes";
import { UserRole } from "@sam-monorepo/database/browser";
import { AuditEventType } from "@sam-monorepo/domain";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import {
  createSession,
  startApi,
  TEST_NOW,
  truncateAllTables,
  type TestApi,
} from "../../test/apiHarness.js";
import {
  createAuthenticationService,
  MCP_CLIENT_ID,
} from "../../test/authenticationService.js";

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

test("shows, changes and disconnects an own connected client", async () => {
  const admin = await createSession("admin", {
    permissionStrings: ["mcp;use"],
    user: { role: UserRole.ADMIN, discordTwoFactorEnabled: true },
  });
  const authenticationService = await createAuthenticationService();
  const { grantId } = await authenticationService.connect(admin.userId);
  const params = { grant_id: grantId };
  const client = api.createClient({
    sessionToken: admin.sessionToken,
    adminMode: true,
  });
  const clientWithoutAdminMode = api.createClient({
    sessionToken: admin.sessionToken,
  });

  await client.request(renameOwnGrantRoute, {
    params,
    body: { custom_name: " Laptop " },
  });
  await client.request(setOwnGrantToolRoute, {
    params: { ...params, tool_name: "delete_ship" },
    body: { enabled: false },
  });
  await client.request(setOwnGrantToolGroupRoute, {
    params: { ...params, tool_group: "wiki" },
    body: { enabled: false },
  });
  await expect(
    client.request(setOwnGrantToolRoute, {
      params: { ...params, tool_name: "unknown_tool" },
      body: { enabled: false },
    }),
  ).rejects.toBeInstanceOf(NotFoundError);
  await expect(
    clientWithoutAdminMode.request(setOwnGrantAdminModeRoute, {
      params,
      body: { enabled: true },
    }),
  ).rejects.toBeInstanceOf(ForbiddenError);
  await client.request(setOwnGrantAdminModeRoute, {
    params,
    body: { enabled: true },
  });

  const { grants, toolGroups, adminModeToolGroups } = await client.request(
    listOwnGrantsRoute,
    {},
  );
  expect(grants).toEqual([
    {
      id: grantId,
      clientId: MCP_CLIENT_ID,
      clientHost: "client.example.com",
      clientName: "Client",
      customName: "Laptop",
      redirectHost: "client.example.com",
      userAgent: null,
      createdAt: expect.any(Date),
      lastUsedAt: null,
      adminModeEnabledAt: TEST_NOW,
      disabledToolNames: ["delete_ship"],
      disabledToolGroups: ["wiki"],
    },
  ]);
  const toToolNames = (groups: typeof toolGroups) =>
    groups.flatMap(({ tools }) => tools.map(({ name }) => name));
  expect(toToolNames(toolGroups)).toContain("get_user");
  expect(toToolNames(toolGroups)).not.toContain("delete_ship");
  expect(toToolNames(adminModeToolGroups)).toContain("delete_ship");

  await client.request(revokeOwnGrantRoute, { params });
  await expect(client.request(listOwnGrantsRoute, {})).resolves.toMatchObject({
    grants: [],
  });
  expect(api.auditEvents.map(({ type }) => type)).toContain(
    AuditEventType.OAUTH_GRANT_REVOKED,
  );
});
