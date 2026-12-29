import {
  listOwnDesktopCompanionSignInsRoute,
  revokeOwnDesktopCompanionSignInRoute,
} from "@sam-monorepo/api-contract/routes";
import { DESKTOP_COMPANION_CLIENT_ID } from "@sam-monorepo/domain";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import {
  createSession,
  startApi,
  truncateAllTables,
  type TestApi,
} from "../../test/apiHarness.js";
import { createLoginService } from "../../test/loginService.js";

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

test("shows and ends an own sign-in of the desktop companion", async () => {
  const { userId, sessionToken } = await createSession("member");
  const loginService = await createLoginService();
  const { grantId } = await loginService.connect(
    userId,
    DESKTOP_COMPANION_CLIENT_ID,
  );
  // An MCP client is no sign-in
  await loginService.connect(userId);
  const client = api.createClient({ sessionToken });
  const params = { grant_id: grantId };

  await expect(
    client.request(listOwnDesktopCompanionSignInsRoute, {}),
  ).resolves.toEqual({
    signIns: [
      {
        id: grantId,
        userAgent: null,
        createdAt: expect.any(Date),
        onlineRuntimes: [],
      },
    ],
  });

  await expect(
    client.request(revokeOwnDesktopCompanionSignInRoute, { params }),
  ).resolves.toEqual({ isChanged: true });
  await expect(
    client.request(revokeOwnDesktopCompanionSignInRoute, { params }),
  ).resolves.toEqual({ isChanged: false });
  await expect(
    client.request(listOwnDesktopCompanionSignInsRoute, {}),
  ).resolves.toEqual({ signIns: [] });
});
