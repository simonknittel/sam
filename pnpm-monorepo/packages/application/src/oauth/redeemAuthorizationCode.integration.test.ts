import { prisma } from "@sam-monorepo/database";
import { AuditEventType } from "@sam-monorepo/domain";
import { createHash, randomBytes } from "node:crypto";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import {
  CLEARED_USER,
  createCitizenWithPermissions,
} from "../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../test/database.js";
import { createTestSigningKey } from "../../test/signingKey.js";
import type { Actor } from "../actor.js";
import type { SigningKey } from "../context.js";
import { createGrantWithAuthorizationCode } from "./createGrantWithAuthorizationCode.js";
import { OAuthTokenErrorCode } from "./errors.js";
import { redeemAuthorizationCode } from "./redeemAuthorizationCode.js";
import { refreshAccessToken } from "./refreshAccessToken.js";
import { hashOpaqueToken } from "./secrets.js";

const CLIENT_ID = "https://client.example.com/oauth/metadata.json";

const REDIRECT_URI = "https://client.example.com/callback";

const PERMISSIONS = ["login;manage", "mcp;use"];

const INVALID_GRANT = { error: OAuthTokenErrorCode.InvalidGrant };

let signingKey: SigningKey;
let actor: Actor;

beforeEach(async () => {
  await truncateAllTables();
  signingKey = await createTestSigningKey();

  const citizen = await createCitizenWithPermissions(
    "client-user",
    PERMISSIONS,
    [],
    CLEARED_USER,
  );
  actor = createTestActor({
    userId: citizen.userId!,
    permissionStrings: PERMISSIONS,
  });
});

const createContext = () =>
  createTestApplicationContext({ signingKey: async () => signingKey });

const createPkcePair = () => {
  const verifier = randomBytes(32).toString("base64url");

  return {
    verifier,
    challenge: createHash("sha256").update(verifier).digest("base64url"),
  };
};

/** The consent of the user: a grant and its authorization code */
const authorizeClient = async () => {
  const pkce = createPkcePair();
  const { grantId, code } = await createGrantWithAuthorizationCode(
    createContext().context,
    actor,
    {
      client: { clientId: CLIENT_ID, clientName: "Client" },
      redirectUri: REDIRECT_URI,
      codeChallenge: pkce.challenge,
      customName: null,
      disabledToolNames: [],
      userAgent: null,
    },
  );

  const tokenRequest = {
    grant_type: "authorization_code" as const,
    code,
    redirect_uri: REDIRECT_URI,
    client_id: CLIENT_ID,
    code_verifier: pkce.verifier,
  };

  return { grantId, code, tokenRequest };
};

test("a token request with a wrong code_verifier gets invalid_grant and uses up the code", async () => {
  const { code, tokenRequest } = await authorizeClient();
  const { context } = createContext();

  await expect(
    redeemAuthorizationCode(context, {
      ...tokenRequest,
      code_verifier: createPkcePair().verifier,
    }),
  ).rejects.toMatchObject(INVALID_GRANT);

  await expect(
    prisma.oAuthAuthorizationCode.findUniqueOrThrow({
      where: { codeHash: hashOpaqueToken(code) },
    }),
  ).resolves.toMatchObject({ usedAt: expect.any(Date) });
  await expect(
    redeemAuthorizationCode(context, tokenRequest),
  ).rejects.toMatchObject(INVALID_GRANT);
  expect(await prisma.oAuthRefreshToken.count()).toBe(0);
});

test("a second redemption of a code gets invalid_grant and revokes the grant with the tokens of the first redemption", async () => {
  const { grantId, tokenRequest } = await authorizeClient();
  const { context, auditEvents } = createContext();

  const tokens = await redeemAuthorizationCode(context, tokenRequest);

  await expect(
    redeemAuthorizationCode(context, tokenRequest),
  ).rejects.toMatchObject(INVALID_GRANT);

  await expect(
    prisma.oAuthGrant.findUniqueOrThrow({ where: { id: grantId } }),
  ).resolves.toMatchObject({ revokedAt: expect.any(Date) });
  await expect(
    refreshAccessToken(context, {
      grant_type: "refresh_token",
      refresh_token: tokens.refresh_token,
      client_id: CLIENT_ID,
    }),
  ).rejects.toMatchObject(INVALID_GRANT);
  expect(auditEvents.map(({ type }) => type)).toEqual([
    AuditEventType.OAUTH_GRANT_REVOKED,
  ]);
});

test("a token request with a different redirect_uri or client_id gets invalid_grant", async () => {
  for (const mismatch of [
    { redirect_uri: "https://client.example.com/other-callback" },
    { client_id: "https://attacker.example.com/oauth/metadata.json" },
  ]) {
    const { tokenRequest } = await authorizeClient();

    await expect(
      redeemAuthorizationCode(createContext().context, {
        ...tokenRequest,
        ...mismatch,
      }),
      JSON.stringify(mismatch),
    ).rejects.toMatchObject(INVALID_GRANT);
  }

  expect(await prisma.oAuthRefreshToken.count()).toBe(0);
});
