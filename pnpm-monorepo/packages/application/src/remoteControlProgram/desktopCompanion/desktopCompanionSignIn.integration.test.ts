import { prisma } from "@sam-monorepo/database";
import {
  AuditEventType,
  RELAY_PROTOCOL_VERSION,
  RuntimeKind,
} from "@sam-monorepo/domain";
import { createLocalJWKSet } from "jose";
import { createHash, randomBytes } from "node:crypto";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import { createTestRelayService } from "../../../test/relayService.js";
import { createCitizenActor } from "../../../test/remoteControlProgram.js";
import { createTestSigningKey } from "../../../test/signingKey.js";
import type { Actor } from "../../actor.js";
import { SIGNING_KEY_ALGORITHM, type SigningKey } from "../../context.js";
import { ForbiddenError, NotFoundError } from "../../errors.js";
import { createGrantWithAuthorizationCode } from "../../oauth/createGrantWithAuthorizationCode.js";
import { getDesktopCompanionClientId } from "../../oauth/desktopCompanionClient.js";
import { OAuthTokenErrorCode } from "../../oauth/errors.js";
import { redeemAuthorizationCode } from "../../oauth/redeemAuthorizationCode.js";
import { refreshAccessToken } from "../../oauth/refreshAccessToken.js";
import { OAuthResource } from "../../oauth/resources.js";
import {
  AuthorizationRequestValidationKind,
  validateAuthorizationRequest,
} from "../../oauth/validateAuthorizationRequest.js";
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

/** The program listens on a random port of the loopback interface */
const REDIRECT_URI = "http://127.0.0.1:53682/callback";

const REMOTE_CONTROL_PROGRAM_RESOURCE =
  "https://sam.example.com/api/remote-control-program";

const OWNER_PERMISSIONS = ["login;manage", "remoteControlProgram;use"];

const MCP_CLIENT_ID = "https://client.example.com/oauth/metadata.json";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";

let signingKey: SigningKey;

beforeEach(async () => {
  await truncateAllTables();
  signingKey = await createTestSigningKey();
});

/** The app: it signs the tokens */
const createAppContext = () =>
  createTestApplicationContext({
    signingKey: async () => signingKey,
    relay: createTestRelayService().relay,
  });

/** The relay service: no signing key, the key set of the app */
const createRelayContext = () =>
  createTestApplicationContext({
    connectionTokenVerificationKey: createLocalJWKSet({
      keys: [
        {
          ...signingKey.publicJwk,
          kid: signingKey.keyId,
          alg: SIGNING_KEY_ALGORITHM,
        },
      ],
    }),
  }).context;

const createOwner = (permissionStrings = OWNER_PERMISSIONS) =>
  createCitizenActor("owner", permissionStrings);

const createPkcePair = () => {
  const verifier = randomBytes(32).toString("base64url");

  return {
    verifier,
    challenge: createHash("sha256").update(verifier).digest("base64url"),
  };
};

const createAuthorizationParameters = (
  clientId: string,
  redirectUri: string,
  codeChallenge: string,
) => ({
  response_type: "code",
  client_id: clientId,
  redirect_uri: redirectUri,
  code_challenge: codeChallenge,
  code_challenge_method: "S256",
  state: "state",
  scope: "remote_control_program",
  resource: REMOTE_CONTROL_PROGRAM_RESOURCE,
});

/** The login of the program up to the token response, like the program does it */
const signInDesktopCompanion = async (actor: Actor) => {
  const { context } = createAppContext();
  const clientId = getDesktopCompanionClientId(context);
  const pkce = createPkcePair();

  const validation = await validateAuthorizationRequest(
    context,
    createAuthorizationParameters(clientId, REDIRECT_URI, pkce.challenge),
  );
  if (validation.kind !== AuthorizationRequestValidationKind.Valid)
    throw new Error(`The request is not valid: ${validation.kind}`);

  expect(validation).toMatchObject({
    client: { clientId, clientName: "SAM Desktop Companion" },
    redirectUri: REDIRECT_URI,
    scope: "remote_control_program",
    resource: REMOTE_CONTROL_PROGRAM_RESOURCE,
    oauthResource: OAuthResource.RemoteControlProgram,
  });

  const { code } = await createGrantWithAuthorizationCode(context, actor, {
    ...validation,
    customName: null,
    disabledToolNames: [],
    userAgent: USER_AGENT,
  });

  return {
    clientId,
    tokens: await redeemAuthorizationCode(context, {
      grant_type: "authorization_code",
      code,
      redirect_uri: REDIRECT_URI,
      client_id: clientId,
      code_verifier: pkce.verifier,
      resource: REMOTE_CONTROL_PROGRAM_RESOURCE,
    }),
  };
};

test("a connection token works only for the runtime kind of its source", async () => {
  const owner = await createOwner();
  const { context } = createAppContext();
  const { tokens } = await signInDesktopCompanion(owner);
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
      await authenticateDesktopCompanion(context, tokens.access_token),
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
    protocol_version: RELAY_PROTOCOL_VERSION,
    oauth_grant_id: connection.oauthGrantId,
  });
};

test("a sign-in is online while a desktop companion with a token of its grant is online", async () => {
  const owner = await createOwner();
  const { context } = createAppContext();
  const authenticate = async (actor: Actor) => {
    const { tokens } = await signInDesktopCompanion(actor);
    return authenticateDesktopCompanion(context, tokens.access_token);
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
  const { context, auditEvents } = createAppContext();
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
      resource: "https://sam.example.com/api/mcp",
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

test("an admin in admin mode cannot consent to the desktop companion without remoteControlProgram;use", async () => {
  const member = await createOwner(["login;manage"]);
  const admin = createTestActor({
    userId: member.userId,
    citizen: member.citizen,
    permissionStrings: ["login;manage"],
    adminMode: true,
  });

  await expect(signInDesktopCompanion(admin)).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.PermissionMissing),
  );
  expect(await prisma.oAuthGrant.count()).toBe(0);
});

test("a refresh keeps the scope of the grant, and ignores the scope of the other resource", async () => {
  const owner = await createOwner();
  const { context } = createAppContext();
  const { clientId, tokens } = await signInDesktopCompanion(owner);

  const refreshed = await refreshAccessToken(context, {
    grant_type: "refresh_token",
    refresh_token: tokens.refresh_token,
    client_id: clientId,
    scope: "mcp remote_control_program offline_access",
  });
  expect(refreshed.scope).toBe("remote_control_program");

  await expect(
    refreshAccessToken(context, {
      grant_type: "refresh_token",
      refresh_token: refreshed.refresh_token,
      client_id: clientId,
      scope: "unknown",
    }),
  ).rejects.toMatchObject({ error: OAuthTokenErrorCode.InvalidScope });
});
