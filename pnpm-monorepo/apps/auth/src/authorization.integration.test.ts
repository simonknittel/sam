import {
  OAuthResource,
  resolvePrincipal,
  verifyAccessToken,
} from "@sam-monorepo/application";
import { prisma } from "@sam-monorepo/database";
import {
  AuditEventType,
  DESKTOP_COMPANION_CLIENT_ID,
} from "@sam-monorepo/domain";
import { createRemoteJWKSet } from "jose";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, expect, test } from "vitest";
import {
  API_BASE_URL,
  CHAT_GPT,
  CLAUDE_CODE,
  createMember,
  startAuth,
  TEST_NOW,
  truncateAllTables,
  type ConsentChoice,
  type TestAuth,
} from "../test/authHarness.js";

/** A native client listens on a random port */
const CLAUDE_CODE_REDIRECT_URI = "http://localhost:53682/callback";
const COMPANION_REDIRECT_URI = "http://127.0.0.1:53682/callback";

let auth: TestAuth;

const atSecond = (second: number) =>
  new Date(TEST_NOW.getTime() + second * 1000);

const connectClaudeCode = async (
  { discordAccount }: Awaited<ReturnType<typeof createMember>>,
  choice?: ConsentChoice,
) =>
  auth.connect(
    CLAUDE_CODE.client_id,
    CLAUDE_CODE_REDIRECT_URI,
    discordAccount,
    choice,
  );

beforeEach(async () => {
  await truncateAllTables();
  auth = await startAuth();
  auth.documents.set(CLAUDE_CODE.client_id, CLAUDE_CODE);
  auth.documents.set(CHAT_GPT.client_id, CHAT_GPT);
});

afterEach(async () => {
  await auth.stop();
});

test("an MCP client gets tokens for the API service, with the name and the tools that the user selected", async () => {
  const member = await createMember("Owner");

  const { consent, answer, tokens } = await connectClaudeCode(member, {
    customName: " Laptop ",
    disabledTools: ["get_user"],
    disabledGroups: ["wiki"],
  });

  expect(consent.text).toContain("Claude Code");
  expect(consent.text).toContain("claude.ai");
  // A browser uses the first button of the form for the Enter key
  expect(/value="(allow|deny)"/.exec(consent.text)?.[1]).toBe("allow");
  // Else the browser shows the page without its look
  const style = /<style>([\s\S]*?)<\/style>/.exec(consent.text)?.[1] ?? "";
  expect(consent.headers.get("content-security-policy")).toContain(
    `'sha256-${createHash("sha256").update(style).digest("base64")}'`,
  );
  // Else the browser stops the redirect after the form
  expect(consent.headers.get("content-security-policy")).toContain(
    "form-action 'self' http://localhost:53682;",
  );
  expect(Object.fromEntries(answer.searchParams)).toMatchObject({
    state: "state-of-the-client",
    iss: auth.issuer,
  });
  expect(tokens).toMatchObject({
    status: 200,
    body: { token_type: "Bearer", scope: "mcp", expires_in: 3600 },
  });

  const apiContext = {
    ...auth.context,
    // The library uses the clock of the machine
    now: () => new Date(),
    accessTokenVerificationKey: createRemoteJWKSet(
      new URL("/.well-known/jwks.json", auth.issuer),
    ),
  };
  const token = await verifyAccessToken(
    apiContext,
    tokens.body.access_token ?? "",
    OAuthResource.Mcp,
  );
  expect(token.resource.href).toBe(`${API_BASE_URL}/mcp`);
  expect((await resolvePrincipal(apiContext, token)).actor).toMatchObject({
    userId: member.userId,
    adminMode: false,
  });

  expect(await prisma.oAuthGrant.findFirstOrThrow()).toMatchObject({
    id: token.grantId,
    clientId: CLAUDE_CODE.client_id,
    clientName: "Claude Code",
    customName: "Laptop",
    redirectHost: "localhost",
    userAgent: "Test browser",
  });
  const { grant } = await resolvePrincipal(apiContext, token);
  expect(grant.disabledToolNames).toContain("get_user");
  expect(grant.disabledToolNames).toContain("get_wiki_page");
  expect(grant.disabledToolNames).not.toContain("list_tasks");
  expect(auth.auditEvents.map(({ type }) => type)).toEqual([
    AuditEventType.USER_LOGIN_V3,
    AuditEventType.OAUTH_GRANT_CREATED_V2,
  ]);
});

test("a client that also supports other methods and grant types can connect", async () => {
  const { discordAccount } = await createMember("Owner");

  const { tokens } = await auth.connect(
    CHAT_GPT.client_id,
    CHAT_GPT.redirect_uris[0] ?? "",
    discordAccount,
  );

  expect(tokens.status).toBe(200);
  expect(await prisma.oAuthGrant.findFirstOrThrow()).toMatchObject({
    clientName: "ChatGPT",
    customName: null,
  });
});

test("the desktop companion gets tokens for its own resource, and signs out", async () => {
  const { discordAccount, userId } = await createMember("Owner", [
    "login;manage",
    "remoteControlProgram;use",
  ]);

  const { consent, tokens } = await auth.connect(
    DESKTOP_COMPANION_CLIENT_ID,
    COMPANION_REDIRECT_URI,
    discordAccount,
  );
  expect(consent.text).toContain("SAM Desktop Companion");
  expect(tokens.body.scope).toBe("remote_control_program");

  const refreshToken = tokens.body.refresh_token ?? "";
  const response = await fetch(new URL("/revoke", auth.issuer), {
    method: "POST",
    body: new URLSearchParams({
      client_id: DESKTOP_COMPANION_CLIENT_ID,
      token: refreshToken,
    }),
  });
  expect(response.status).toBe(200);
  expect(await prisma.oAuthGrant.findFirstOrThrow()).toMatchObject({
    revokedAt: TEST_NOW,
    revokedById: userId,
  });
  expect(
    await auth.refresh(DESKTOP_COMPANION_CLIENT_ID, refreshToken),
  ).toMatchObject({ status: 400, body: { error: "invalid_grant" } });
});

test("the second use of a code ends the connection", async () => {
  const { code, codeVerifier } = await connectClaudeCode(
    await createMember("Owner"),
  );

  expect(
    await auth.requestToken({
      grant_type: "authorization_code",
      client_id: CLAUDE_CODE.client_id,
      redirect_uri: CLAUDE_CODE_REDIRECT_URI,
      code,
      code_verifier: codeVerifier,
    }),
  ).toMatchObject({ status: 400, body: { error: "invalid_grant" } });

  expect(await prisma.oAuthGrant.findFirstOrThrow()).toMatchObject({
    revokedAt: TEST_NOW,
    revokedById: null,
  });
  expect(
    await prisma.oAuthProviderRecord.count({
      where: { grantId: { not: null } },
    }),
  ).toBe(0);
});

test("a refresh replaces the token, a lost answer permits one more try, and a stolen token ends the connection", async () => {
  const { tokens } = await connectClaudeCode(await createMember("Owner"));
  const refresh = (token: string | undefined, second: number) => {
    auth.setTime(atSecond(second));
    return auth.refresh(CLAUDE_CODE.client_id, token ?? "");
  };
  const first = tokens.body.refresh_token;

  const lost = await refresh(first, 10);
  expect(lost.status).toBe(200);
  const second = await refresh(first, 20);
  expect(second.status).toBe(200);
  const third = await refresh(second.body.refresh_token, 1000);
  expect(third.status).toBe(200);

  // The thief sends the token of the lost answer
  expect(await refresh(lost.body.refresh_token, 1010)).toMatchObject({
    status: 400,
    body: { error: "invalid_grant" },
  });
  expect((await refresh(third.body.refresh_token, 1020)).status).toBe(400);
  expect(auth.auditEvents.at(-1)).toMatchObject({
    type: AuditEventType.OAUTH_GRANT_REVOKED,
    createdById: null,
  });
});

test("a refresh fails without the permission, and works again when it is back", async () => {
  const member = await createMember("Owner");
  const { tokens } = await connectClaudeCode(member);
  const refreshToken = tokens.body.refresh_token ?? "";
  const setBannedAt = (bannedAt: Date | null) =>
    prisma.user.update({ where: { id: member.userId }, data: { bannedAt } });

  await setBannedAt(TEST_NOW);
  expect(await auth.refresh(CLAUDE_CODE.client_id, refreshToken)).toMatchObject(
    { status: 400, body: { error: "invalid_grant" } },
  );

  await setBannedAt(null);
  expect((await auth.refresh(CLAUDE_CODE.client_id, refreshToken)).status).toBe(
    200,
  );
});

test("the kill switch of a resource stops the pages and the tokens of its clients", async () => {
  const { tokens } = await connectClaudeCode(await createMember("Owner"));
  auth.turnedOffResources.add(OAuthResource.Mcp);

  expect(
    await auth.refresh(CLAUDE_CODE.client_id, tokens.body.refresh_token ?? ""),
  ).toMatchObject({
    status: 503,
    body: { error: "temporarily_unavailable" },
  });
  const { url } = auth.createAuthorization(
    CLAUDE_CODE.client_id,
    CLAUDE_CODE_REDIRECT_URI,
  );
  expect((await auth.createBrowser().open(url)).text).toContain(
    "Diese Verbindung ist zurzeit nicht verfügbar.",
  );

  auth.turnedOffResources.clear();
  expect(
    (await auth.refresh(CLAUDE_CODE.client_id, tokens.body.refresh_token ?? ""))
      .status,
  ).toBe(200);
});
