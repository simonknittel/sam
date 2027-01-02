import { prisma } from "@sam-monorepo/database";
import { OAuthProviderRecordKind } from "@sam-monorepo/database/client";
import {
  AuditEventType,
  DESKTOP_COMPANION_CLIENT_ID,
  RuntimeKind,
} from "@sam-monorepo/domain";
import { createLocalJWKSet } from "jose";
import { beforeEach, expect, test } from "vitest";
import { signTestAccessToken } from "../../../test/accessToken.js";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import { createTestRelayService } from "../../../test/relayService.js";
import { createCitizenActor } from "../../../test/remoteControlProgram.js";
import { createTestSigningKey } from "../../../test/signingKey.js";
import type { Actor } from "../../actor.js";
import { SIGNING_KEY_ALGORITHM, type SigningKey } from "../../context.js";
import { ForbiddenError, NotFoundError } from "../../errors.js";
import { InvalidTokenError } from "../../oauth/errors.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import { authenticateRuntimeConnection } from "../runtimes/authenticateRuntimeConnection.js";
import { claimRuntimePresence } from "../runtimes/claimRuntimePresence.js";
import { endRuntimeLease } from "../runtimes/endRuntimeLease.js";
import {
  authenticateDesktopCompanion,
  issueDesktopCompanionConnectionToken,
  issueRuntimeConnectionToken,
} from "../runtimes/issueRuntimeConnectionToken.js";
import { listOwnDesktopCompanionSignIns } from "./listOwnDesktopCompanionSignIns.js";
import { revokeOwnDesktopCompanionSignIn } from "./revokeOwnDesktopCompanionSignIn.js";

const RUNTIME_ID = "0b6f1d3e-2a4c-4e8f-9a1b-3c5d7e9f1a2b";

const BROWSER_RUNTIME_ID = "7c1e5a90-3b2d-4f6e-8a7b-9c0d1e2f3a4b";

const OWNER_PERMISSIONS = ["login;manage", "remoteControlProgram;use"];

const MCP_CLIENT_ID = "https://client.example.com/oauth/metadata.json";

let signingKey: SigningKey;

beforeEach(async () => {
  await truncateAllTables();
  signingKey = await createTestSigningKey();
});

const getKeySet = () =>
  createLocalJWKSet({
    keys: [
      {
        ...signingKey.publicJwk,
        kid: signingKey.keyId,
        alg: SIGNING_KEY_ALGORITHM,
      },
    ],
  });

/**
 * The API service: it signs the connection tokens. In this test, one key signs
 * all tokens.
 */
const createApiContext = () =>
  createTestApplicationContext({
    signingKey: async () => signingKey,
    accessTokenVerificationKey: getKeySet(),
    relay: createTestRelayService().relay,
  });

/** The relay service: no signing key, the key set of the app */
const createRelayContext = () =>
  createTestApplicationContext({ connectionTokenVerificationKey: getKeySet() })
    .context;

const createOwner = () => createCitizenActor("owner", OWNER_PERMISSIONS);

/** The grant, the refresh token and an access token of a login of the program */
const signInDesktopCompanion = async ({ userId }: Actor, subject = userId) => {
  const { urls } = createApiContext().context;
  const grant = await prisma.oAuthGrant.create({
    data: {
      userId,
      clientId: DESKTOP_COMPANION_CLIENT_ID,
      clientName: "SAM Desktop Companion",
      redirectHost: "127.0.0.1",
      scope: "remote_control_program",
      resource: urls.remoteControlProgramResourceUrl.href,
    },
  });
  await prisma.oAuthProviderRecord.create({
    data: {
      idHash: grant.id,
      kind: OAuthProviderRecordKind.RefreshToken,
      payload: {},
      grantId: grant.id,
      expiresAt: new Date("2100-01-01T00:00:00.000Z"),
    },
  });

  return {
    accessToken: await signTestAccessToken({
      signingKey,
      urls,
      grant: { ...grant, userId: subject },
      issuedAt: TEST_NOW,
    }),
  };
};

test("a connection token works only for the runtime kind of its source", async () => {
  const owner = await createOwner();
  const { context } = createApiContext();
  const { accessToken } = await signInDesktopCompanion(owner);
  const authenticate = (token: string, runtimeKind: RuntimeKind) =>
    authenticateRuntimeConnection(createRelayContext(), {
      token,
      runtime_id: RUNTIME_ID,
      runtime_kind: runtimeKind,
    });
  const refusal = new ForbiddenError(
    RemoteControlProgramErrorMessage.ConnectionTokenNotValid,
  );

  // The token of the OAuth grant of the desktop companion
  const { token: desktopCompanionToken } =
    await issueDesktopCompanionConnectionToken(
      context,
      await authenticateDesktopCompanion(context, accessToken),
      { runtime_id: RUNTIME_ID },
    );
  await expect(
    authenticate(desktopCompanionToken, RuntimeKind.desktop_companion),
  ).resolves.toMatchObject({
    userId: owner.userId,
    runtimeKind: RuntimeKind.desktop_companion,
    actor: { adminMode: false },
  });
  await expect(
    authenticate(desktopCompanionToken, RuntimeKind.browser),
  ).rejects.toThrow(refusal);

  // The token of a session
  const { token: sessionToken } = await issueRuntimeConnectionToken(
    context,
    owner,
    { runtime_id: RUNTIME_ID },
  );
  await expect(
    authenticate(sessionToken, RuntimeKind.desktop_companion),
  ).rejects.toThrow(refusal);
});

test("a sign-in works with the id of the user and with the id of the citizen, and not with a different one", async () => {
  const owner = await createOwner();
  const { context } = createApiContext();
  const authenticate = async (subject: string) =>
    authenticateDesktopCompanion(
      context,
      (await signInDesktopCompanion(owner, subject)).accessToken,
    );

  for (const subject of [owner.userId, owner.citizen!.id])
    await expect(authenticate(subject)).resolves.toBeDefined();
  await expect(authenticate("different")).rejects.toBeInstanceOf(
    InvalidTokenError,
  );
});

/** The handshake of the relay service up to the claim of the presence */
const connectRuntime = async (
  token: string,
  runtimeId: string,
  runtimeKind: RuntimeKind,
) => {
  const relayContext = createRelayContext();
  const connection = await authenticateRuntimeConnection(relayContext, {
    token,
    runtime_id: runtimeId,
    runtime_kind: runtimeKind,
  });

  return claimRuntimePresence(relayContext, connection.actor, {
    runtime_id: runtimeId,
    runtime_kind: runtimeKind,
    runtime_version: "0.1.0",
    oauth_grant_id: connection.oauthGrantId,
  });
};

test("a sign-in is online while a desktop companion with a token of its grant is online", async () => {
  const owner = await createOwner();
  const { context } = createApiContext();
  const authenticate = async (actor: Actor) => {
    const { accessToken } = await signInDesktopCompanion(actor);
    return authenticateDesktopCompanion(context, accessToken);
  };
  const principal = await authenticate(owner);
  const otherPrincipal = await authenticate(owner);
  const { token: desktopCompanionToken } =
    await issueDesktopCompanionConnectionToken(context, principal, {
      runtime_id: RUNTIME_ID,
    });
  const { token: browserToken } = await issueRuntimeConnectionToken(
    context,
    owner,
    { runtime_id: BROWSER_RUNTIME_ID },
  );
  const listOnlineRuntimesBySignIn = async () => {
    const { signIns } = await listOwnDesktopCompanionSignIns(context, owner);
    return new Map(signIns.map((signIn) => [signIn.id, signIn.onlineRuntimes]));
  };

  const presence = await connectRuntime(
    desktopCompanionToken,
    RUNTIME_ID,
    RuntimeKind.desktop_companion,
  );
  // A browser runtime has no grant, thus it belongs to no sign-in
  await connectRuntime(browserToken, BROWSER_RUNTIME_ID, RuntimeKind.browser);

  await expect(listOnlineRuntimesBySignIn()).resolves.toEqual(
    new Map([
      [principal.grant.id, [presence]],
      [otherPrincipal.grant.id, []],
    ]),
  );

  await endRuntimeLease(createRelayContext(), owner, {
    runtime_id: RUNTIME_ID,
    connected_at: presence.connectedAt,
  });
  await expect(listOnlineRuntimesBySignIn()).resolves.toEqual(
    new Map([
      [principal.grant.id, []],
      [otherPrincipal.grant.id, []],
    ]),
  );
});

test("the sign-out revokes only an own grant of the desktop companion, and a second sign-out changes nothing", async () => {
  const owner = await createOwner();
  const otherUser = await createCitizenActor("otherUser", OWNER_PERMISSIONS);
  const { context, auditEvents } = createApiContext();
  await signInDesktopCompanion(owner);
  const {
    signIns: [signIn],
  } = await listOwnDesktopCompanionSignIns(context, owner);
  const signOut = (actor: Actor, grantId: string) =>
    revokeOwnDesktopCompanionSignIn(context, actor, { grant_id: grantId });
  const notFound = new NotFoundError(
    RemoteControlProgramErrorMessage.DesktopCompanionSignInNotFound,
  );
  const mcpGrant = await prisma.oAuthGrant.create({
    data: {
      userId: owner.userId,
      clientId: MCP_CLIENT_ID,
      clientName: "MCP client",
      redirectHost: "client.example.com",
      scope: "mcp",
      resource: "https://sam-api.example.com/mcp",
    },
  });

  await expect(signOut(otherUser, signIn!.id)).rejects.toThrow(notFound);
  await expect(signOut(owner, mcpGrant.id)).rejects.toThrow(notFound);
  await expect(
    prisma.oAuthGrant.count({ where: { revokedAt: { not: null } } }),
  ).resolves.toBe(0);

  await expect(signOut(owner, signIn!.id)).resolves.toEqual({
    isChanged: true,
  });
  await expect(signOut(owner, signIn!.id)).resolves.toEqual({
    isChanged: false,
  });
  expect(auditEvents.map((event) => event.type)).toEqual([
    AuditEventType.OAUTH_GRANT_REVOKED,
  ]);
});
