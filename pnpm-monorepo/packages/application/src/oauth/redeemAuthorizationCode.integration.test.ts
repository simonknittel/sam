import { prisma } from "@sam-monorepo/database";
import {
  AuditEventType,
  REMOTE_CONTROL_PROGRAM_SCOPE,
} from "@sam-monorepo/domain";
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
import { createAppLoginContext } from "./appLogin.js";
import { createGrantWithAuthorizationCode } from "./createGrantWithAuthorizationCode.js";
import { getDesktopCompanionClientId } from "./desktopCompanionClient.js";
import { OAuthTokenErrorCode } from "./errors.js";
import { redeemAuthorizationCode } from "./redeemAuthorizationCode.js";
import { refreshAccessToken } from "./refreshAccessToken.js";
import { hashOpaqueToken } from "./secrets.js";

const CLIENT_ID = getDesktopCompanionClientId(
  createTestApplicationContext().context,
);

const REDIRECT_URI = "http://127.0.0.1:53682/callback";

const PERMISSIONS = ["login;manage", "remoteControlProgram;use"];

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
    citizen: { id: citizen.id, handle: citizen.handle },
    permissionStrings: PERMISSIONS,
  });
});

const createContext = () => {
  const { context, auditEvents } = createTestApplicationContext({
    signingKey: async () => signingKey,
  });

  return { context: createAppLoginContext(context), auditEvents };
};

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
  const { code } = await createGrantWithAuthorizationCode(
    createContext().context,
    actor,
    {
      redirectUri: REDIRECT_URI,
      codeChallenge: pkce.challenge,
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

  return { code, tokenRequest };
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
  const { tokenRequest } = await authorizeClient();
  const { context, auditEvents } = createContext();

  const tokens = await redeemAuthorizationCode(context, tokenRequest);
  expect(tokens.scope).toBe(REMOTE_CONTROL_PROGRAM_SCOPE);

  await expect(
    redeemAuthorizationCode(context, tokenRequest),
  ).rejects.toMatchObject(INVALID_GRANT);

  await expect(prisma.oAuthGrant.findFirstOrThrow()).resolves.toMatchObject({
    revokedAt: expect.any(Date),
  });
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

test("a token request with a different redirect_uri or client_id is refused", async () => {
  for (const [mismatch, error] of [
    [
      { redirect_uri: "http://127.0.0.1:53683/callback" },
      OAuthTokenErrorCode.InvalidGrant,
    ],
    [
      { client_id: "https://client.example.com/oauth/metadata.json" },
      OAuthTokenErrorCode.InvalidClient,
    ],
  ] as const) {
    const { tokenRequest } = await authorizeClient();

    await expect(
      redeemAuthorizationCode(createContext().context, {
        ...tokenRequest,
        ...mismatch,
      }),
      JSON.stringify(mismatch),
    ).rejects.toMatchObject({ error });
  }

  expect(await prisma.oAuthRefreshToken.count()).toBe(0);
});
