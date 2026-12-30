import { createHash, randomUUID } from "node:crypto";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { text } from "node:stream/consumers";

/** The fields of a Discord account that SAM reads */
export interface FakeDiscordAccount {
  readonly id: string;
  readonly email: string | null;
  readonly mfaEnabled: boolean;
  readonly isGuildMember: boolean;
}

interface PendingCode {
  readonly account: FakeDiscordAccount;
  readonly codeChallenge: string;
  readonly redirectUri: string;
}

const API_PATH = "/api/v10";
const AUTHORIZATION_PATH = "/oauth2/authorize";

const respond = (response: ServerResponse, status: number, body: object) => {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
};

/** The account and its label on the page */
export interface FakeDiscordChoice {
  readonly label: string;
  readonly account: FakeDiscordAccount;
}

export interface FakeDiscordOptions {
  readonly port?: number;
  /** The accounts on the page where a person selects one (local stack) */
  readonly listChoices?: () => Promise<readonly FakeDiscordChoice[]>;
}

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) => `&#${character.codePointAt(0)?.toString()};`,
  );

/**
 * The part of Discord that a login uses: the token endpoint with PKCE, the
 * profile and the membership of the guild. Without `listChoices`, the caller
 * answers the page where a person selects the account (`createCallbackUrl()`).
 */
export const startFakeDiscord = async ({
  port = 0,
  listChoices,
}: FakeDiscordOptions = {}) => {
  const codes = new Map<string, PendingCode>();
  const accounts = new Map<string, FakeDiscordAccount>();

  /** The answer of Discord after the person selected the account */
  const createCallbackUrl = (
    authorizationUrl: string,
    account: FakeDiscordAccount,
  ) => {
    const { searchParams } = new URL(authorizationUrl, "http://localhost");
    const redirectUri = searchParams.get("redirect_uri") ?? "";
    const code = randomUUID();
    codes.set(code, {
      account,
      redirectUri,
      codeChallenge: searchParams.get("code_challenge") ?? "",
    });

    const callbackUrl = new URL(redirectUri);
    callbackUrl.searchParams.set("code", code);
    callbackUrl.searchParams.set("state", searchParams.get("state") ?? "");
    return callbackUrl.href;
  };

  const server = createServer((request, response) => {
    void (async () => {
      const path = new URL(request.url ?? "/", "http://localhost").pathname;

      if (path === "/") return respond(response, 200, { status: "ok" });

      if (path === AUTHORIZATION_PATH && listChoices) {
        const links = (await listChoices()).map(
          ({ label, account }) =>
            `<li><a href="${escapeHtml(createCallbackUrl(request.url ?? "", account))}">${escapeHtml(label)}</a></li>`,
        );
        response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        response.end(
          `<!doctype html><title>Fake Discord</title><h1>Fake Discord</h1><p>Log in as:</p><ul>${links.join("")}</ul>`,
        );
        return;
      }

      if (request.method === "POST" && path === `${API_PATH}/oauth2/token`) {
        const form = new URLSearchParams(await text(request));
        const code = form.get("code") ?? "";
        const pendingCode = codes.get(code);
        codes.delete(code);
        const challenge = createHash("sha256")
          .update(form.get("code_verifier") ?? "")
          .digest("base64url");
        if (
          !pendingCode ||
          !form.get("client_secret") ||
          pendingCode.codeChallenge !== challenge ||
          pendingCode.redirectUri !== form.get("redirect_uri")
        )
          return respond(response, 400, { error: "invalid_grant" });

        const accessToken = randomUUID();
        accounts.set(accessToken, pendingCode.account);
        return respond(response, 200, {
          access_token: accessToken,
          token_type: "Bearer",
          expires_in: 604_800,
          refresh_token: randomUUID(),
          scope: "identify email guilds.members.read",
        });
      }

      const account = accounts.get(
        request.headers.authorization?.replace(/^Bearer /, "") ?? "",
      );
      if (!account) return respond(response, 401, { message: "Unauthorized" });

      if (path === `${API_PATH}/users/@me`)
        return respond(response, 200, {
          id: account.id,
          email: account.email,
          avatar: null,
          mfa_enabled: account.mfaEnabled,
        });

      if (/\/users\/@me\/guilds\/[^/]+\/member$/.test(path))
        return account.isGuildMember
          ? respond(response, 200, { avatar: null })
          : respond(response, 404, { message: "Unknown Guild" });

      return respond(response, 404, { message: "Unknown route" });
    })();
  });
  await new Promise<void>((resolve) =>
    server.listen(port, "127.0.0.1", resolve),
  );
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    apiBaseUrl: `${origin}${API_PATH}`,
    authorizationUrl: `${origin}${AUTHORIZATION_PATH}`,
    createCallbackUrl,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
};

export type FakeDiscord = Awaited<ReturnType<typeof startFakeDiscord>>;
