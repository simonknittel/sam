import {
  authenticateDesktopCompanion,
  createActor,
  issueDesktopCompanionConnectionToken,
  issueRuntimeConnectionToken,
  type ApplicationContext,
  type CitizenRealtimeEvent,
  type LogArguments,
  type Logger,
  type SigningKey,
} from "@sam-monorepo/application";
import {
  DESKTOP_COMPANION_CLIENT_ID,
  DownMessageType,
  REMOTE_CONTROL_PROGRAM_SCOPE,
  transformPermissionStringToPermissionSet,
} from "@sam-monorepo/domain";
import { createRelayClient } from "@sam-monorepo/infrastructure";
import { createPublicKey } from "node:crypto";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { signTestAccessToken } from "../../../packages/application/test/accessToken.js";
import { createTestSigningKey } from "../../../packages/application/test/signingKey.js";
import { createRelayApplicationContext } from "../src/applicationContext.js";
import type { FeedEntryDelivery } from "../src/delivery/index.js";
import { parseRelayEnvironment } from "../src/env.js";
import { createProgramSwitch } from "../src/programSwitch.js";
import type { RelayTiming } from "../src/relayConnection.js";
import { createRelayServer } from "../src/relayServer.js";
import { createOAuthGrant, OWNER_PERMISSION_STRINGS } from "./database.js";
import { TestRuntimeClient } from "./runtimeClient.js";

/** The app of the tests: the issuer of the tokens and the permitted origin */
export const APP_BASE_URL = "https://sam.example.com";

const REQUEST_TIMEOUT_MILLISECONDS = 5_000;

/** The default of `PUSHER_CHANNELS_MAXIMUM_EVENT_PAYLOAD_KILOBYTES` */
const MAXIMUM_EVENT_PAYLOAD_BYTES = 100 * 1_024;

/**
 * The JSON Web Key Set of the app, like `/.well-known/jwks.json`. A test can
 * make it fail like an app that does not answer correctly.
 */
const startKeySetServer = async (signingKey: SigningKey) => {
  let isAvailable = true;
  const server = createServer((_request, response) => {
    if (!isAvailable) {
      response.writeHead(500);
      response.end();
      return;
    }

    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify({
        keys: [
          {
            ...signingKey.publicJwk,
            kid: signingKey.keyId,
            alg: signingKey.algorithm,
            use: "sig",
          },
        ],
      }),
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  return {
    server,
    setAvailable: (nextIsAvailable: boolean) => {
      isAvailable = nextIsAvailable;
    },
  };
};

const getUrl = (server: Server, path: string) =>
  new URL(path, `http://127.0.0.1:${(server.address() as AddressInfo).port}`);

/** Records the deliveries instead of the publication to the realtime server */
const createTestDelivery = <Input>() => {
  const deliveries: Input[] = [];

  const delivery = {
    deliver: (input: Input) => {
      deliveries.push(input);
    },
    close: async () => undefined,
  };

  return { delivery, deliveries };
};

export interface LogRecord {
  readonly level: keyof Logger;
  readonly message: string;
  readonly args: LogArguments | undefined;
}

interface Owner {
  readonly userId: string;
  readonly citizenId: string;
  readonly handle: string;
}

interface TestRelayOptions {
  readonly timing?: Partial<RelayTiming>;
  readonly maximumUnauthenticatedSockets?: number;
}

/**
 * Starts a relay service with its composition root, the database of the
 * testcontainer, a local key set of the app, a program switch that the test
 * sets, a recording delivery of the feed entries, and a realtime server that
 * records the events of the states
 */
export const startRelay = async ({
  timing,
  maximumUnauthenticatedSockets,
}: TestRelayOptions = {}) => {
  const signingKey = await createTestSigningKey();
  const keySet = await startKeySetServer(signingKey);
  const programSwitch = createProgramSwitch();
  const feedEntryDelivery =
    createTestDelivery<Parameters<FeedEntryDelivery["deliver"]>[0]>();
  const logRecords: LogRecord[] = [];
  const log: Logger = {
    info: (message, args) => logRecords.push({ level: "info", message, args }),
    warn: (message, args) => logRecords.push({ level: "warn", message, args }),
    error: (message, args) =>
      logRecords.push({ level: "error", message, args }),
  };

  const environment = parseRelayEnvironment({
    NODE_ENV: "test",
    DATABASE_URL: process.env.DATABASE_URL,
    APP_BASE_URL,
    APP_JWKS_URL: getUrl(keySet.server, "/.well-known/jwks.json").href,
  });
  const relayContext = createRelayApplicationContext({
    environment,
    log,
    programSwitch,
  });
  const publishedEvents: CitizenRealtimeEvent[] = [];
  const context: ApplicationContext = {
    ...relayContext.context,
    realtime: {
      terminateUserConnections: async () => undefined,
      publishToCitizens: async (events) => {
        publishedEvents.push(...events);
      },
    },
  };
  const server = createRelayServer({
    context,
    feedEntryDelivery: feedEntryDelivery.delivery,
    maximumEventPayloadBytes: MAXIMUM_EVENT_PAYLOAD_BYTES,
    programSwitch,
    keySet: relayContext.keySet,
    isDatabaseAvailable: relayContext.isDatabaseAvailable,
    appOrigin: new URL(APP_BASE_URL).origin,
    timing,
    maximumUnauthenticatedSockets,
  });
  const port = await server.listen(0);
  const relayUrl = `ws://127.0.0.1:${port}`;

  /**
   * The app and the API service: they sign the connection tokens and call the
   * internal endpoints. In the tests, one key signs all tokens.
   */
  const createAppContext = (now = new Date()): ApplicationContext => ({
    ...context,
    now: () => new Date(now),
    signingKey: async () => signingKey,
    accessTokenVerificationKey: () => createPublicKey(signingKey.privateKey),
    relay: createRelayClient({
      url: relayUrl,
      signingKey: async () => signingKey,
      issuer: context.urls.issuer,
      requestTimeoutMilliseconds: REQUEST_TIMEOUT_MILLISECONDS,
      log,
    }),
  });

  const createOwnerActor = (owner: Owner) =>
    createActor({
      userId: owner.userId,
      userRole: null,
      emailConfirmedAt: new Date(),
      citizen: { id: owner.citizenId, handle: owner.handle },
      roleIds: new Set(),
      discordUserId: null,
      discordTwoFactorEnabled: false,
      permissionSets: OWNER_PERMISSION_STRINGS.map(
        transformPermissionStringToPermissionSet,
      ),
      adminMode: false,
    });

  /** A connection token of the app, with the time of the app at `now` */
  const issueToken = async (owner: Owner, runtimeId: string, now?: Date) =>
    (
      await issueRuntimeConnectionToken(
        createAppContext(now),
        createOwnerActor(owner),
        { runtime_id: runtimeId },
      )
    ).token;

  /**
   * The login of a desktop companion without the authentication service: an
   * OAuth grant and an access token. It gives the connection tokens of the
   * grant, like the route of the API service.
   */
  const signInDesktopCompanion = async (owner: Owner) => {
    const appContext = createAppContext();
    const clientId = DESKTOP_COMPANION_CLIENT_ID;
    const grantId = await createOAuthGrant({
      userId: owner.userId,
      clientId,
      scope: REMOTE_CONTROL_PROGRAM_SCOPE,
      resource: appContext.urls.remoteControlProgramResourceUrl.href,
    });
    const accessToken = await signTestAccessToken({
      signingKey,
      urls: appContext.urls,
      grant: {
        id: grantId,
        userId: owner.userId,
        clientId,
        scope: REMOTE_CONTROL_PROGRAM_SCOPE,
      },
    });

    return {
      grantId,
      issueToken: async (runtimeId: string) =>
        (
          await issueDesktopCompanionConnectionToken(
            appContext,
            await authenticateDesktopCompanion(appContext, accessToken),
            { runtime_id: runtimeId },
          )
        ).token,
    };
  };

  return {
    relayUrl,
    signingKey,
    /** The log records of the relay service */
    logRecords,
    context,
    /** The calls of the delivery of the feed entries */
    deliveries: feedEntryDelivery.deliveries,
    /** The events of the states for the browsers of the viewers */
    publishedEvents,
    /** Sets the Unleash flag `DisableRemoteControlProgram` (the kill switch) */
    setProgramTurnedOff: (isTurnedOff: boolean) => {
      programSwitch.set(isTurnedOff);
    },
    /** False: the key set of the app answers with an error */
    setKeySetAvailable: keySet.setAvailable,
    createAppContext,
    createOwnerActor,
    issueToken,
    signInDesktopCompanion,
    getHttpUrl: (path: string) => new URL(path, `http://127.0.0.1:${port}`),
    openClient: (headers?: Record<string, string>) =>
      TestRuntimeClient.open(relayUrl, headers),
    /** Opens a connection with a new token, and waits for the `welcome` */
    connect: async (owner: Owner, runtimeId: string) => {
      const client = await TestRuntimeClient.open(relayUrl);
      client.sendHello(await issueToken(owner, runtimeId), runtimeId);
      const welcome = await client.waitForMessage(DownMessageType.Welcome);
      return { client, welcome };
    },
    stop: async () => {
      await server.close();
      keySet.server.close();
    },
  };
};

export type TestRelay = Awaited<ReturnType<typeof startRelay>>;
