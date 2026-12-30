import {
  ApiRequestHeader,
  ApiSurface,
  ProblemCode,
} from "@sam-monorepo/api-contract/routes";
import { prisma } from "@sam-monorepo/database";
import {
  AuditEventType,
  DESKTOP_COMPANION_CLIENT_ID,
} from "@sam-monorepo/domain";
import { createRemoteKeySet } from "@sam-monorepo/infrastructure";
import { createHash } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { createTestRelayService } from "../../../../packages/application/test/relayService.js";
import { createTestSigningKey } from "../../../../packages/application/test/signingKey.js";
import {
  createSession,
  SERVICE_CREDENTIAL,
  startApi,
  truncateAllTables,
  type TestApi,
} from "../../test/apiHarness.js";
import { createAuthenticationService } from "../../test/authenticationService.js";

const PROTOCOL_VERSION = "2026-07-28";

const MCP_PATH = "/mcp";
const MCP_METADATA_PATH = "/.well-known/oauth-protected-resource/mcp";
const CONNECTION_TOKEN_PATH = "/remote-control-program/connection-token";
const COMPANION_METADATA_PATH =
  "/.well-known/oauth-protected-resource/remote-control-program";

const RUNTIME_ID = "0b6f1d3e-2a4c-4e8f-9a1b-3c5d7e9f1a2b";

const TWO_HOURS_IN_MILLISECONDS = 2 * 60 * 60 * 1000;

/** The MCP SDK compares the expiry of a token with the real time */
const now = new Date();

let authenticationService: Awaited<
  ReturnType<typeof createAuthenticationService>
>;
let api: TestApi;
let turnedOff = { mcpServer: false, remoteControlProgram: false };

beforeAll(async () => {
  authenticationService = await createAuthenticationService();
  const signingKey = await createTestSigningKey();
  api = await startApi({
    now,
    accessTokenVerificationKey:
      authenticationService.accessTokenVerificationKey,
    signingKey: async () => signingKey,
    relay: createTestRelayService().relay,
    isMcpServerTurnedOff: () => turnedOff.mcpServer,
    isRemoteControlProgramTurnedOff: async () => turnedOff.remoteControlProgram,
  });
});

afterAll(async () => {
  await api.server.close();
});

beforeEach(async () => {
  turnedOff = { mcpServer: false, remoteControlProgram: false };
  await truncateAllTables();
});

const get = (path: string) => fetch(new URL(path, api.baseUrl));

const toAuthorization = (accessToken: string | null) => ({
  ...(accessToken !== null && { authorization: `Bearer ${accessToken}` }),
});

const callGetUser = (accessToken: string | null, baseUrl = api.baseUrl) =>
  fetch(new URL(MCP_PATH, baseUrl), {
    method: "POST",
    headers: {
      ...toAuthorization(accessToken),
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": PROTOCOL_VERSION,
      "mcp-method": "tools/call",
      "mcp-name": "get_user",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "get_user",
        arguments: {},
        _meta: {
          "io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
          "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" },
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });

interface ConnectionTokenRequest {
  readonly baseUrl?: string;
  readonly body?: object;
}

const requestConnectionToken = (
  accessToken: string | null,
  {
    baseUrl = api.baseUrl,
    body = { runtime_id: RUNTIME_ID },
  }: ConnectionTokenRequest = {},
) =>
  fetch(new URL(CONNECTION_TOKEN_PATH, baseUrl), {
    method: "POST",
    headers: {
      ...toAuthorization(accessToken),
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });

const connectMember = async (
  clientId?: string,
  permissionStrings = ["mcp;use", "remoteControlProgram;use"],
) => {
  const member = await createSession("member", { permissionStrings });
  const connection = await authenticationService.connect(
    member.userId,
    clientId,
  );

  return { ...member, ...connection };
};

test("a tool call stores the connection in its audit event", async () => {
  const { userId, grantId, issueAccessToken } = await connectMember();

  const response = await callGetUser(await issueAccessToken());

  expect(response.status).toBe(200);
  expect(response.headers.get("access-control-allow-origin")).toBe("*");
  await expect(response.json()).resolves.toMatchObject({
    result: { structuredContent: { id: userId } },
  });
  await api.pendingWork.waitForAll();
  await expect(
    prisma.auditEvent.findMany({
      select: {
        type: true,
        createdById: true,
        oauthGrantId: true,
        triggeredViaMcp: true,
      },
    }),
  ).resolves.toEqual([
    {
      type: AuditEventType.USER_READ,
      createdById: userId,
      oauthGrantId: grantId,
      triggeredViaMcp: true,
    },
  ]);
});

test("the MCP server refuses each token that is not valid for it", async () => {
  const { userId, grantId, issueAccessToken } = await connectMember();
  const companion = await authenticationService.connect(
    userId,
    DESKTOP_COMPANION_CLIENT_ID,
  );
  const accessToken = await issueAccessToken();
  const expectStatus = async (token: string | null, status: number) => {
    const response = await callGetUser(token);
    expect(response.status).toBe(status);
    return response;
  };

  const response = await expectStatus(null, 401);
  expect(response.headers.get("www-authenticate")).toContain(
    `resource_metadata="http://127.0.0.1${MCP_METADATA_PATH}"`,
  );
  await expectStatus(
    await issueAccessToken({
      issuedAt: new Date(now.getTime() - TWO_HOURS_IN_MILLISECONDS),
    }),
    401,
  );
  await expectStatus(await companion.issueAccessToken(), 401);

  // The token itself stays valid
  await expectStatus(accessToken, 200);
  await prisma.user.update({
    where: { id: userId },
    data: { bannedAt: now },
  });
  await expectStatus(accessToken, 401);
  await prisma.user.update({
    where: { id: userId },
    data: { bannedAt: null },
  });
  await prisma.permissionString.deleteMany({
    where: { permissionString: "mcp;use" },
  });
  await expectStatus(accessToken, 403);
  await prisma.oAuthGrant.update({
    where: { id: grantId },
    data: { revokedAt: now },
  });
  await expectStatus(accessToken, 401);
});

test("an unavailable key set of the authentication service is no error of the token", async () => {
  const { userId, issueAccessToken } = await connectMember();
  const companion = await authenticationService.connect(
    userId,
    DESKTOP_COMPANION_CLIENT_ID,
  );
  const { server, baseUrl } = await startApi({
    now,
    // No program listens on the port
    accessTokenVerificationKey: createRemoteKeySet(
      new URL("http://127.0.0.1:9"),
    ),
  });

  for (const response of [
    await callGetUser(await issueAccessToken(), baseUrl),
    await requestConnectionToken(await companion.issueAccessToken(), {
      baseUrl,
    }),
  ]) {
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "temporarily_unavailable",
    });
  }
  await server.close();
});

test("the desktop companion gets a connection token for its access token", async () => {
  const { citizenId, userId, issueAccessToken } = await connectMember(
    DESKTOP_COMPANION_CLIENT_ID,
  );
  const accessToken = await issueAccessToken();
  const mcpClient = await authenticationService.connect(userId);

  const response = await requestConnectionToken(accessToken);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  await expect(response.json()).resolves.toEqual({
    token: expect.any(String),
    relay_url: "wss://relay.example.com/",
    citizen_id: citizenId,
  });

  const invalidBody = await requestConnectionToken(accessToken, { body: {} });
  expect(invalidBody.status).toBe(400);
  await expect(invalidBody.json()).resolves.toEqual({
    error: "invalid_request",
  });

  for (const token of [null, await mcpClient.issueAccessToken()]) {
    const refusal = await requestConnectionToken(token, { body: {} });
    expect(refusal.status).toBe(401);
    expect(refusal.headers.get("www-authenticate")).toContain(
      `resource_metadata="http://127.0.0.1${COMPANION_METADATA_PATH}"`,
    );
  }
});

test("the kill switch of a resource stops only its paths", async () => {
  const { userId, issueAccessToken } = await connectMember();
  const companion = await authenticationService.connect(
    userId,
    DESKTOP_COMPANION_CLIENT_ID,
  );
  const readStatuses = async () => ({
    mcpServer: [
      (await callGetUser(await issueAccessToken())).status,
      (await get("/.well-known/oauth-protected-resource")).status,
      (await get(MCP_METADATA_PATH)).status,
    ],
    remoteControlProgram: [
      (await requestConnectionToken(await companion.issueAccessToken())).status,
      (await get(COMPANION_METADATA_PATH)).status,
    ],
  });

  turnedOff = { mcpServer: true, remoteControlProgram: false };
  await expect(readStatuses()).resolves.toEqual({
    mcpServer: [503, 503, 503],
    remoteControlProgram: [200, 200],
  });

  turnedOff = { mcpServer: false, remoteControlProgram: true };
  await expect(readStatuses()).resolves.toEqual({
    mcpServer: [200, 200, 200],
    remoteControlProgram: [503, 503],
  });
});

test("an access token gives no access to the routes of the contract", async () => {
  const { issueAccessToken } = await connectMember();
  const authorization = toAuthorization(await issueAccessToken());

  for (const path of [
    `${ApiSurface.Public}/penalty-entries`,
    `${ApiSurface.FirstParty}/mcp-grants`,
  ])
    for (const headers of [
      authorization,
      {
        ...authorization,
        [ApiRequestHeader.ServiceCredential]: SERVICE_CREDENTIAL,
      },
    ]) {
      const response = await fetch(new URL(path, api.baseUrl), { headers });
      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toMatchObject({
        code: ProblemCode.Unauthenticated,
      });
    }
});

test("the addresses in the files for AI agents give files with their digests", async () => {
  const readDigest = async (url: string) => {
    const response = await get(new URL(url).pathname);
    expect(response.headers.get("content-type")).toBe("application/zip");
    return createHash("sha256")
      .update(new Uint8Array(await response.arrayBuffer()))
      .digest("hex");
  };

  const marketplace = (await (
    await get("/ai-agents/claude/marketplace.json")
  ).json()) as { plugins: { source: { url: string; sha256: string } }[] };
  expect(marketplace.plugins).toHaveLength(1);
  for (const { source } of marketplace.plugins)
    await expect(readDigest(source.url)).resolves.toBe(source.sha256);

  const index = (await (
    await get("/.well-known/agent-skills/index.json")
  ).json()) as { skills: { url: string; digest: string }[] };
  expect(index.skills.length).toBeGreaterThan(0);
  for (const { url, digest } of index.skills)
    await expect(readDigest(url)).resolves.toBe(digest.replace("sha256:", ""));
});
