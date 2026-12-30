import type { APIRequestContext } from "@playwright/test";
import {
  OAuthProviderRecordKind,
  type PrismaClient,
  type User,
} from "@sam-monorepo/database/client";
import {
  DESKTOP_COMPANION_CLIENT_ID,
  REMOTE_CONTROL_PROGRAM_SCOPE,
  type ConnectionTokenAnswer,
} from "@sam-monorepo/domain";
import { calculateJwkThumbprint, exportJWK, SignJWT } from "jose";
import { createPrivateKey, createPublicKey, randomUUID } from "node:crypto";
import { authSigningKey, type ServiceUrls } from "../setup/stack";

/**
 * The connections of the OAuth clients. The login itself has its own tests with
 * real requests (apps/auth), and one test here goes through the pages of the
 * authentication service
 * (tests/remote-control-program-desktop-companion.spec.ts). The other tests
 * need only a connected client, thus these helpers make the grant and the
 * access token as the authentication service does.
 */

export const MCP_CLIENT_HOST = "client.example.com";
export const MCP_CLIENT_NAME = "Playwright MCP Client";

const ONE_HOUR_IN_SECONDS = 60 * 60;

const CHROME_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";

interface OAuthClient {
  readonly clientId: string;
  readonly clientName: string;
  readonly redirectHost: string;
  readonly scope: string;
  readonly resourcePath: string;
}

export const MCP_CLIENT: OAuthClient = {
  clientId: `https://${MCP_CLIENT_HOST}/oauth/metadata.json`,
  clientName: MCP_CLIENT_NAME,
  redirectHost: "localhost",
  scope: "mcp",
  resourcePath: "/mcp",
};

export const DESKTOP_COMPANION_CLIENT: OAuthClient = {
  clientId: DESKTOP_COMPANION_CLIENT_ID,
  clientName: "SAM Desktop Companion",
  redirectHost: "127.0.0.1",
  scope: REMOTE_CONTROL_PROGRAM_SCOPE,
  resourcePath: "/remote-control-program",
};

export interface ClientConnection {
  readonly grantId: string;
  readonly accessToken: string;
}

const signAccessToken = async (
  { apiUrl, authUrl }: ServiceUrls,
  { clientId, scope, resourcePath }: OAuthClient,
  { grantId, userId }: { readonly grantId: string; readonly userId: string },
) => {
  const privateKey = createPrivateKey(
    Buffer.from(authSigningKey, "base64").toString("utf8"),
  );
  const keyId = await calculateJwkThumbprint(
    await exportJWK(createPublicKey(privateKey)),
  );

  return new SignJWT({ client_id: clientId, scope, grant_id: grantId })
    .setProtectedHeader({ alg: "ES256", kid: keyId, typ: "at+jwt" })
    .setIssuer(authUrl)
    .setAudience(new URL(resourcePath, apiUrl).href)
    .setSubject(userId)
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(`${ONE_HOUR_IN_SECONDS}s`)
    .sign(privateKey);
};

/** Connects the client to the user, as the consent and the first token do */
export const connectClient = async (
  prisma: PrismaClient,
  urls: ServiceUrls,
  { id: userId }: Pick<User, "id">,
  client: OAuthClient,
): Promise<ClientConnection> => {
  const { clientId, clientName, redirectHost, scope, resourcePath } = client;
  const { id: grantId } = await prisma.oAuthGrant.create({
    data: {
      userId,
      clientId,
      clientName,
      redirectHost,
      userAgent: CHROME_USER_AGENT,
      scope,
      resource: new URL(resourcePath, urls.apiUrl).href,
      // The lists show only a connection with a refresh token
      providerRecords: {
        create: {
          idHash: randomUUID(),
          kind: OAuthProviderRecordKind.RefreshToken,
          payload: {},
          expiresAt: new Date(Date.now() + ONE_HOUR_IN_SECONDS * 1000),
        },
      },
    },
  });

  return {
    grantId,
    accessToken: await signAccessToken(urls, client, { grantId, userId }),
  };
};

export interface ConnectionTokenResult {
  readonly status: number;
  readonly wwwAuthenticate: string | null;
  /** Only for a 200. It holds the token: assert its other fields. */
  readonly body: ConnectionTokenAnswer | null;
}

/** The request of the desktop companion for a connection token */
export const requestConnectionToken = async (
  request: APIRequestContext,
  { apiUrl }: Pick<ServiceUrls, "apiUrl">,
  accessToken: string,
  runtimeId: string,
): Promise<ConnectionTokenResult> => {
  const response = await request.post(
    new URL("/remote-control-program/connection-token", apiUrl).href,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { runtime_id: runtimeId },
    },
  );

  return {
    status: response.status(),
    wwwAuthenticate: response.headers()["www-authenticate"] ?? null,
    body: response.ok()
      ? ((await response.json()) as ConnectionTokenResult["body"])
      : null,
  };
};
