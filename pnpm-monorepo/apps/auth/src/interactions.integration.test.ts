import { prisma } from "@sam-monorepo/database";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import {
  API_BASE_URL,
  CLAUDE_CODE,
  createMember,
  MCP_PERMISSIONS,
  startAuth,
  TEST_NOW,
  truncateAllTables,
  type TestAuth,
} from "../test/authHarness.js";

const REDIRECT_URI = "http://localhost:53682/callback";

let auth: TestAuth;

const createAuthorization = (parameters?: Record<string, string>) =>
  auth.createAuthorization(CLAUDE_CODE.client_id, REDIRECT_URI, parameters);

beforeEach(async () => {
  await truncateAllTables();
  auth = await startAuth();
  auth.documents.set(CLAUDE_CODE.client_id, CLAUDE_CODE);
});

afterEach(async () => {
  await auth.stop();
});

test.each([
  {
    name: "a person without a SAM account",
    text: "Melde dich zuerst bei SAM an.",
    create: async () => ({
      id: "unknown-discord",
      email: "unknown@example.com",
      mfaEnabled: true,
      isGuildMember: true,
    }),
  },
  {
    name: "a banned user",
    text: "Dein Account wurde gesperrt.",
    create: async () =>
      (await createMember("Banned", MCP_PERMISSIONS, { bannedAt: TEST_NOW }))
        .discordAccount,
  },
  {
    name: "a person outside of the guild",
    text: "kein Mitglied unseres Discord-Servers",
    create: async () => ({
      ...(await createMember("Outside")).discordAccount,
      isGuildMember: false,
    }),
  },
  {
    name: "a user without a confirmed email address",
    text: "Bestätige zuerst deine E-Mail-Adresse in SAM.",
    create: async () =>
      (
        await createMember("Unconfirmed", MCP_PERMISSIONS, {
          emailVerified: null,
        })
      ).discordAccount,
  },
  {
    name: "a user without two-factor authentication",
    text: "Zwei-Faktor-Authentifizierung",
    create: async () => ({
      ...(
        await createMember("Unprotected", [...MCP_PERMISSIONS, "role;manage"])
      ).discordAccount,
      mfaEnabled: false,
    }),
  },
  {
    name: "a user without the clearance",
    text: "noch nicht für SAM freigeschaltet",
    create: async () => (await createMember("New", ["mcp;use"])).discordAccount,
  },
  {
    name: "a user without the permission",
    text: "Du hast keine Berechtigung, den MCP-Server zu nutzen.",
    create: async () =>
      (await createMember("Other", ["login;manage"])).discordAccount,
  },
])("$name gets the reason, and no connection", async ({ text, create }) => {
  const page = await auth.signIn(
    auth.createBrowser(),
    createAuthorization().url,
    await create(),
  );

  expect(page.status).toBe(403);
  expect(page.text).toContain(text);
  expect(await prisma.oAuthGrant.count()).toBe(0);
});

test("the client learns that the user denied the access", async () => {
  const { discordAccount } = await createMember("Owner");
  const browser = auth.createBrowser();
  const consent = await auth.signIn(
    browser,
    createAuthorization().url,
    discordAccount,
  );

  const { url } = await browser.open(consent.url, { decision: "deny" });

  expect(new URL(url).searchParams.get("error")).toBe("access_denied");
  expect(await prisma.oAuthGrant.count()).toBe(0);
});

test("each connection needs a new login, also for a different person in the same browser", async () => {
  const browser = auth.createBrowser();
  for (const handle of ["First", "Second"]) {
    const { discordAccount } = await createMember(handle);

    const consent = await auth.signIn(
      browser,
      createAuthorization().url,
      discordAccount,
    );

    expect(consent.text).toContain(handle);
    const { url } = await auth.approve(browser, consent.url);
    expect(new URL(url).searchParams.has("code")).toBe(true);
  }
});

test("the path that continues a request starts no new one, and never redirects to an address of its query", async () => {
  const { discordAccount } = await createMember("Owner");
  const browser = auth.createBrowser();
  await auth.signIn(browser, createAuthorization().url, discordAccount);
  const { search } = new URL(createAuthorization().url);

  // The browser still has the session of the login
  expect((await browser.open(`/authorize/${search}`)).status).toBe(404);
  expect(
    await auth.createBrowser().open(`/authorize/unknown${search}`),
  ).toMatchObject({
    status: 400,
    url: `${auth.issuer}/authorize/unknown${search}`,
  });
});

test("a different browser cannot open or answer the consent", async () => {
  const { discordAccount } = await createMember("Owner");
  const consent = await auth.signIn(
    auth.createBrowser(),
    createAuthorization().url,
    discordAccount,
  );

  const otherBrowser = auth.createBrowser();
  expect((await otherBrowser.open(consent.url)).status).toBe(400);
  expect(
    (await otherBrowser.open(consent.url, { decision: "allow" })).status,
  ).toBe(400);
  expect(await prisma.oAuthGrant.count()).toBe(0);
});

test("a callback with a different state is refused", async () => {
  const { discordAccount } = await createMember("Owner");
  const browser = auth.createBrowser();
  const { url } = await browser.open(createAuthorization().url);
  const callbackUrl = new URL(
    auth.discord.createCallbackUrl(url, discordAccount),
  );
  callbackUrl.searchParams.set("state", "state-of-an-attacker");

  const page = await browser.open(callbackUrl.href);

  expect(page.status).toBe(502);
  expect(page.text).toContain("Erneut versuchen");
});

describe("an authorization request that is not valid", () => {
  test("never goes to an address that the client did not register", async () => {
    const { url } = auth.createAuthorization(
      CLAUDE_CODE.client_id,
      "https://evil.example/callback",
    );

    const page = await auth.createBrowser().open(url);

    expect(page.status).toBe(400);
    expect(page.text).toContain("nicht registriert");
    expect(page.text).not.toContain("evil.example");
  });

  test.each<{ name: string; parameters: Record<string, string> }>([
    { name: "without PKCE", parameters: { code_challenge: "" } },
    {
      name: "with a different resource",
      parameters: { resource: `${API_BASE_URL}/remote-control-program` },
    },
    {
      name: "with a different response type",
      parameters: { response_type: "token" },
    },
  ])(
    "$name gives a link to the client, not a redirect",
    async ({ parameters }) => {
      const page = await auth
        .createBrowser()
        .open(createAuthorization(parameters).url);

      expect(page.status).toBe(400);
      expect(page.text).toContain("Zurück zur Anwendung");
      expect(page.text).toMatch(/localhost:53682\/callback[?#]error=/);
    },
  );

  test("of an unknown client shows a page", async () => {
    const { url } = auth.createAuthorization(
      "https://unknown.example/client",
      REDIRECT_URI,
    );

    expect((await auth.createBrowser().open(url)).text).toContain(
      "Die Beschreibung der Anwendung",
    );
  });
});

test("the metadata offers only what the service supports", async () => {
  const response = await fetch(
    new URL("/.well-known/oauth-authorization-server", auth.issuer),
  );
  const metadata = (await response.json()) as Record<string, unknown>;

  expect(response.headers.get("access-control-allow-origin")).toBe("*");
  expect(metadata).toMatchObject({
    issuer: auth.issuer,
    authorization_endpoint: `${auth.issuer}/authorize`,
    token_endpoint: `${auth.issuer}/token`,
    revocation_endpoint: `${auth.issuer}/revoke`,
    jwks_uri: `${auth.issuer}/.well-known/jwks.json`,
    client_id_metadata_document_supported: true,
    code_challenge_methods_supported: ["S256"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    response_types_supported: ["code"],
    token_endpoint_auth_methods_supported: ["none"],
  });
  const keySet = (await (await fetch(String(metadata.jwks_uri))).json()) as {
    keys: object[];
  };
  expect(keySet.keys).toHaveLength(1);
  expect(keySet.keys[0]).not.toHaveProperty("d");
});

test("the service has no other pages of the library, and answers only for its own host", async () => {
  for (const path of ["/session/end", "/me", "/request", "/reg"])
    expect((await fetch(new URL(path, auth.issuer))).status).toBe(404);

  const getStatusAtOtherHost = async (path: string) =>
    (
      await fetch(
        new URL(path, auth.issuer).href.replace("127.0.0.1", "localhost"),
      )
    ).status;
  expect(
    await getStatusAtOtherHost("/.well-known/oauth-authorization-server"),
  ).toBe(421);
  // The API service reads the keys at the internal address
  expect(await getStatusAtOtherHost("/.well-known/jwks.json")).toBe(200);
});
