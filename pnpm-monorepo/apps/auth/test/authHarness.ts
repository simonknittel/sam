import {
  createApplicationUrls,
  type OAuthResource,
} from "@sam-monorepo/application";
import type { Prisma } from "@sam-monorepo/database/client";
import { createDiscordUserClient } from "@sam-monorepo/infrastructure";
import { createHash, generateKeyPairSync, randomBytes } from "node:crypto";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../../packages/application/test/applicationContext.js";
import { createCitizenWithPermissions } from "../../../packages/application/test/citizensWithPermissions.js";
import { createServer } from "../src/createServer.js";
import { createDiscordLogin } from "../src/discordLogin.js";
import { readSigningKeys } from "../src/signingKeys.js";
import { startFakeDiscord, type FakeDiscordAccount } from "./fakeDiscord.js";

export { TEST_NOW } from "../../../packages/application/test/applicationContext.js";
export { truncateAllTables } from "../../../packages/application/test/database.js";

export const API_BASE_URL = "https://api.example.com";

const CLIENT_DOCUMENT = {
  application_type: "native",
  grant_types: ["authorization_code", "refresh_token"],
  response_types: ["code"],
  token_endpoint_auth_method: "none",
};

/** The documents of real clients, in the form of December 2026 */
export const CLAUDE_CODE = {
  ...CLIENT_DOCUMENT,
  client_id: "https://claude.ai/oauth/claude-code-client-metadata",
  client_name: "Claude Code",
  redirect_uris: ["http://localhost/callback", "http://127.0.0.1/callback"],
};

export const CHAT_GPT = {
  client_id: "https://chatgpt.com/oauth/client.json",
  client_name: "ChatGPT",
  redirect_uris: ["https://chatgpt.com/connector_platform_oauth_redirect"],
  token_endpoint_auth_method: "private_key_jwt",
  token_endpoint_auth_methods_supported: ["none", "private_key_jwt"],
  grant_types: [
    "authorization_code",
    "refresh_token",
    "urn:ietf:params:oauth:grant-type:jwt-bearer",
  ],
  response_types: ["code"],
};

const createSigningKeyValue = () =>
  Buffer.from(
    generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({
      type: "pkcs8",
      format: "pem",
    }),
  ).toString("base64");

export interface ConsentChoice {
  readonly customName?: string;
  readonly disabledTools?: readonly string[];
  readonly disabledGroups?: readonly string[];
}

/** The form of the consent page as a browser sends it: only the checked boxes */
const createConsentForm = (
  markup: string,
  { customName = "", disabledTools = [], disabledGroups = [] }: ConsentChoice,
) => {
  const form = new URLSearchParams({
    decision: "allow",
    custom_name: customName,
  });
  const unchecked = new Set([...disabledTools, ...disabledGroups]);
  for (const [, name = "", value = ""] of markup.matchAll(
    /name="(enabled_\w+)"\s+value="([^"]+)"/g,
  ))
    if (!unchecked.has(value)) form.append(name, value);

  return form;
};

/** A browser that follows the redirects inside of the authentication service */
export class TestBrowser {
  readonly #cookies = new Map<string, string>();

  constructor(private readonly origin: string) {}

  #store(response: Response) {
    for (const cookie of response.headers.getSetCookie()) {
      const [pair = ""] = cookie.split(";");
      const separator = pair.indexOf("=");
      const name = pair.slice(0, separator);
      const value = pair.slice(separator + 1);
      if (value) this.#cookies.set(name, value);
      else this.#cookies.delete(name);
    }
  }

  /** Stops at a page, or at a redirect to a different origin */
  async open(url: string, form?: Record<string, string> | URLSearchParams) {
    let target = new URL(url, this.origin);
    let init: RequestInit = form
      ? { method: "POST", body: new URLSearchParams(form) }
      : {};

    for (;;) {
      const response = await fetch(target, {
        ...init,
        redirect: "manual",
        headers: {
          cookie: [...this.#cookies]
            .map(([name, value]) => `${name}=${value}`)
            .join("; "),
          "user-agent": "Test browser",
        },
      });
      this.#store(response);

      const location = response.headers.get("location");
      const page = {
        status: response.status,
        headers: response.headers,
        text: await response.text(),
        url: target.href,
      };
      if (!location) return page;

      target = new URL(location, target);
      init = {};
      if (target.origin !== this.origin) return { ...page, url: target.href };
    }
  }
}

export const startAuth = async () => {
  const discord = await startFakeDiscord();
  const documents = new Map<string, object>();
  let now = TEST_NOW;
  const turnedOffResources = new Set<OAuthResource>();

  const environment = {
    AUTH_PUBLIC_URL: "http://127.0.0.1",
    DISCORD_API_BASE_URL: discord.apiBaseUrl,
    DISCORD_AUTHORIZATION_URL: discord.authorizationUrl,
    DISCORD_CLIENT_ID: "discord-client",
    DISCORD_CLIENT_SECRET: "discord-secret",
  };
  // The issuer has the port, thus the port must be known before the start
  const port = 20_000 + Math.floor(Math.random() * 20_000);
  const issuer = `http://127.0.0.1:${port}`;

  const testContext = createTestApplicationContext({
    urls: createApplicationUrls({
      baseUrl: "https://sam.example.com",
      publicUploadBaseUrl: "",
      services: { apiBaseUrl: API_BASE_URL, authBaseUrl: issuer },
    }),
    clientMetadata: {
      fetchDocument: async (url) => {
        const document = documents.get(url.href);
        if (!document) throw new Error("The response has the status 404");

        return { body: JSON.stringify(document), cacheControl: undefined };
      },
    },
  });
  const context = { ...testContext.context, now: () => new Date(now) };

  const server = await createServer({
    context,
    signingKeys: await readSigningKeys([createSigningKeyValue()]),
    cookieKeys: ["test-cookie-key-with-32-characters"],
    discordLogin: createDiscordLogin({
      ...environment,
      AUTH_PUBLIC_URL: issuer,
    }),
    discordUserClient: createDiscordUserClient({
      apiBaseUrl: discord.apiBaseUrl,
      guildId: "guild",
    }),
    isResourceTurnedOff: async (resource) => turnedOffResources.has(resource),
    isHealthy: async () => true,
  });
  await server.listen({ port, host: "127.0.0.1" });

  const createAuthorization = (
    clientId: string,
    redirectUri: string,
    parameters: Record<string, string> = {},
  ) => {
    const codeVerifier = randomBytes(32).toString("base64url");
    const url = new URL("/authorize", issuer);
    url.search = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: redirectUri,
      code_challenge: createHash("sha256")
        .update(codeVerifier)
        .digest("base64url"),
      code_challenge_method: "S256",
      state: "state-of-the-client",
      ...parameters,
    }).toString();

    return { url: url.href, codeVerifier };
  };

  const requestToken = async (form: Record<string, string>) => {
    const response = await fetch(new URL("/token", issuer), {
      method: "POST",
      body: new URLSearchParams(form),
    });

    return {
      status: response.status,
      body: (await response.json()) as Record<string, string>,
    };
  };

  /** The login with Discord, up to the consent or a message */
  const signIn = async (
    browser: TestBrowser,
    authorizationUrl: string,
    account: FakeDiscordAccount,
  ) => {
    const { url } = await browser.open(authorizationUrl);
    if (!url.startsWith(discord.authorizationUrl))
      throw new Error(`No login with Discord, but ${url}`);

    return browser.open(discord.createCallbackUrl(url, account));
  };

  /** Opens the consent and clicks "Erlauben" */
  const approve = async (
    browser: TestBrowser,
    consentUrl: string,
    choice: ConsentChoice = {},
  ) => {
    const { text } = await browser.open(consentUrl);

    return browser.open(consentUrl, createConsentForm(text, choice));
  };

  return {
    ...testContext,
    context,
    issuer,
    approve,
    discord,
    documents,
    turnedOffResources,
    /** Moves the clock */
    setTime: (time: Date) => {
      now = time;
    },
    createBrowser: () => new TestBrowser(issuer),
    createAuthorization,
    requestToken,
    signIn,
    refresh: (clientId: string, refreshToken: string) =>
      requestToken({
        grant_type: "refresh_token",
        client_id: clientId,
        refresh_token: refreshToken,
      }),
    /** The full way of a client to its first tokens */
    connect: async (
      clientId: string,
      redirectUri: string,
      account: FakeDiscordAccount,
      choice?: ConsentChoice,
    ) => {
      const browser = new TestBrowser(issuer);
      const { url, codeVerifier } = createAuthorization(clientId, redirectUri);
      const consent = await signIn(browser, url, account);
      const { url: answerUrl } = await approve(browser, consent.url, choice);
      const answer = new URL(answerUrl);
      const code = answer.searchParams.get("code");
      if (!code) throw new Error(`No code, but ${answerUrl}`);

      return {
        consent,
        answer,
        code,
        codeVerifier,
        tokens: await requestToken({
          grant_type: "authorization_code",
          client_id: clientId,
          redirect_uri: redirectUri,
          code,
          code_verifier: codeVerifier,
        }),
      };
    },
    stop: async () => {
      await server.close();
      await discord.close();
    },
  };
};

export type TestAuth = Awaited<ReturnType<typeof startAuth>>;

export const MCP_PERMISSIONS = ["login;manage", "mcp;use"];

/** A citizen with a SAM account and its Discord account */
export const createMember = async (
  handle: string,
  permissionStrings: readonly string[] = MCP_PERMISSIONS,
  user: Omit<Prisma.UserCreateWithoutCitizenInput, "accounts"> = {},
) => {
  const discordAccount: FakeDiscordAccount = {
    id: `${handle}-discord`,
    email: `${handle.toLowerCase()}@example.com`,
    mfaEnabled: true,
    isGuildMember: true,
  };
  const { id: citizenId, userId } = await createCitizenWithPermissions(
    handle,
    [...permissionStrings],
    [],
    {
      discordId: discordAccount.id,
      user: {
        create: {
          emailVerified: TEST_NOW,
          accounts: {
            create: {
              type: "oauth",
              provider: "discord",
              providerAccountId: discordAccount.id,
            },
          },
          ...user,
        },
      },
    },
  );
  if (!userId) throw new Error("The citizen has no user");

  return { citizenId, userId, discordAccount };
};
