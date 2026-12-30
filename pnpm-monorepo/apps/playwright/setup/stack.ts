import { createHash, createPrivateKey, createPublicKey } from "node:crypto";
import path from "node:path";

export const monorepoRoot = path.resolve(__dirname, "..", "..", "..");
export const appDirectory = path.join(monorepoRoot, "apps", "app");

/**
 * Unique per checkout, thus parallel worktrees do not overwrite each other's
 * images between the build and the start of the containers.
 */
const checkoutId = createHash("sha256")
  .update(monorepoRoot)
  .digest("hex")
  .slice(0, 12);

/**
 * Same pinned image as compose.yml so tests run against the Postgres version
 * the dev stack and production use: PostgreSQL with TimescaleDB.
 */
export const postgresImage =
  "timescale/timescaledb:2.32.2-pg18@sha256:6b38681d5832254df944b5af2afaaacbe624fe51d6a3027d0a6413da4240eedf";

/**
 * The command line of the psql service of compose.yml (see there), with a
 * higher limit of connections
 */
export const postgresCommand = [
  "postgres",
  "-c",
  "shared_preload_libraries=timescaledb",
  "-c",
  "timescaledb.telemetry_level=off",
  /**
   * Each worker has 6 connection pools with a maximum of 10 connections: the
   * app, the API service, the authentication service, the relay service, the
   * collab service and the fixtures. With many workers, the default of 100 is
   * not sufficient: Postgres then refuses connections, and tests fail at
   * random.
   */
  "-c",
  "max_connections=700",
];

/** The environment of the psql service of compose.yml (see there). */
export const postgresEnvironment = { NO_TS_TUNE: "true" } as const;

/** Same pinned image as compose.yml (S3-compatible upload storage). */
export const rustfsImage =
  "rustfs/rustfs:1.0.7@sha256:69bd3c4d8d79b74723bfd68c9fbd9085155d4d4b44a5a136d87502f3075cc68c";

export const s3AccessKeyId = "playwright-s3-access-key";
export const s3SecretAccessKey = "playwright-insecure-s3-secret";
export const s3BucketName = "uploads";
export const s3ContainerPort = 9000;

/**
 * Same bucket setup as the compose.yml rustfs-bootstrap service: anonymous
 * reads so uploaded files are public by unguessable URL like on the real
 * bucket, and CORS for the browser's cross-origin presigned PUTs.
 */
export const s3AnonymousReadPolicy = JSON.stringify({
  Version: "2012-10-17",
  Statement: [
    {
      Effect: "Allow",
      Principal: { AWS: ["*"] },
      Action: ["s3:GetObject"],
      Resource: [`arn:aws:s3:::${s3BucketName}/*`],
    },
  ],
});

export const s3CorsConfiguration = {
  CORSRules: [
    {
      AllowedOrigins: ["*"],
      AllowedMethods: ["GET", "PUT", "HEAD"],
      AllowedHeaders: ["*"],
      ExposeHeaders: ["ETag"],
      MaxAgeSeconds: 3600,
    },
  ],
};

/**
 * All of them are runtime-read server variables, so the RustFS container's
 * random host port only needs to be known when a worker's `next start`
 * launches.
 */
export const s3Environment = (s3Port: number) =>
  ({
    S3_ENDPOINT: `http://localhost:${s3Port}`,
    S3_ACCESS_KEY_ID: s3AccessKeyId,
    S3_SECRET_ACCESS_KEY: s3SecretAccessKey,
    S3_BUCKET_NAME: s3BucketName,
    S3_PUBLIC_URL: `http://localhost:${s3Port}/${s3BucketName}`,
  }) as const;

/** Same pinned image as compose.yml (feature flag server). */
export const unleashImage =
  "unleashorg/unleash-server:8.4.0@sha256:f618b247ef7d85ba7fc3ea93ae0dd34ef44bf6cb574c7e3e7e58c6c975781b5e";

export const unleashContainerPort = 4242;
/** Network alias of the Unleash container, resolvable by the relay containers. */
export const unleashNetworkAlias = "unleash";
export const unleashDatabase = "unleash";
export const unleashBackendToken =
  "default:development.playwright-insecure-backend-token";
export const unleashAdminToken = "*:*.playwright-insecure-admin-token";

/**
 * A flag strategy can match the app of one worker only with this name (see the
 * scopes of fixtures/unleash.ts).
 */
export const unleashAppName = (workerIndex: number) =>
  `sam-playwright-worker-${workerIndex}`;

export const unleashEnvironment = (unleashPort: number, appName: string) =>
  ({
    UNLEASH_SERVER_API_URL: `http://localhost:${unleashPort}/api`,
    UNLEASH_SERVER_API_TOKEN: unleashBackendToken,
    UNLEASH_APP_NAME: appName,
    // Production caches the flag definitions for 30s; a toggle in a test
    // must not wait that out (see tests/unleash.spec.ts).
    UNLEASH_REVALIDATE_SECONDS: "1",
  }) as const;

/** Same pinned image as compose.yml (search index). */
export const meilisearchImage =
  "getmeili/meilisearch:v1.60.2@sha256:b157ba34b1b66bd0a9bfe88a67b50bcd75048a33eea23d5b3a421b42de9fcc64";

export const meilisearchContainerPort = 7700;
export const meilisearchMasterKey = "playwright-insecure-meilisearch-key";

/** The workers share one Meilisearch, thus each worker has its own indexes */
export const meilisearchIndexPrefix = (workerIndex: number) =>
  `worker_${workerIndex}`;

/**
 * The containers of the app and of the API service use the network of the local
 * machine. In the container, these host names resolve to the local machine.
 * Thus the app reaches the services through internal addresses (host names without a dot) like on the
 * server, but with the ports of the local machine.
 */
export enum InternalHost {
  Api = "api",
  Soketi = "soketi",
  Collab = "collab",
  Relay = "relay",
  Meilisearch = "meilisearch",
}

export const internalUrl = (host: InternalHost, port: number) =>
  `http://${host}:${port}`;

export const meilisearchUrl = (state: Pick<StackState, "meilisearchPort">) =>
  `http://127.0.0.1:${state.meilisearchPort}`;

export const meilisearchEnvironment = (
  state: Pick<StackState, "meilisearchPort">,
  workerIndex: number,
) =>
  ({
    MEILISEARCH_URL: internalUrl(
      InternalHost.Meilisearch,
      state.meilisearchPort,
    ),
    MEILISEARCH_SEARCH_KEY: meilisearchMasterKey,
    MEILISEARCH_INDEX_PREFIX: meilisearchIndexPrefix(workerIndex),
    // The language model is too large for the tests
    MEILISEARCH_DISABLE_MEANING: "1",
  }) as const;

export const collabImageTag = `sam-collab-playwright:${checkoutId}`;

export const appImageTag = `sam-app-playwright:${checkoutId}`;
/** The only writable directory of the app container, like on the server */
export const appCacheDirectory = "/monorepo/apps/app/.next/cache";

export const collabJwtSecret = "playwright-insecure-collab-secret";
export const collabPort = 5210;

/** Same pinned image as compose.yml (realtime server, Pusher protocol). */
export const soketiImage =
  "quay.io/soketi/soketi:1.6.1-16-distroless@sha256:22486a3b4ac387a3c7ee97963cccf5189d38c0a54b0d75f10c0881d60437a77a";

export const soketiContainerPort = 6001;
/** Network alias of the Soketi container, resolvable by the relay containers. */
export const soketiNetworkAlias = "soketi";

/**
 * The largest event that Soketi accepts, in kilobytes. The default of the
 * Soketi version, set explicitly like in compose.yml. The relay containers
 * get the same value.
 */
export const soketiMaximumEventPayloadKilobytes = 100;

/**
 * One Soketi app for all workers. The workers do not get the events of other
 * workers, because the channel names contain the random ids of the rows of
 * the worker database (for example `private-citizen-<citizen id>`).
 */
const soketiAppId = "playwright-app-id";
const soketiAppKey = "playwright-app-key";
const soketiAppSecret = "playwright-insecure-app-secret";

export const soketiContainerEnvironment = {
  SOKETI_DEFAULT_APP_ID: soketiAppId,
  SOKETI_DEFAULT_APP_KEY: soketiAppKey,
  SOKETI_DEFAULT_APP_SECRET: soketiAppSecret,
  SOKETI_DEFAULT_APP_USER_AUTHENTICATION: "true",
  SOKETI_EVENT_MAX_SIZE_IN_KB: soketiMaximumEventPayloadKilobytes.toString(),
} as const;

/** Pusher environment of the app */
export const soketiEnvironment = (soketiPort: number) =>
  ({
    PUSHER_CHANNELS_APP_ID: soketiAppId,
    PUSHER_CHANNELS_APP_KEY: soketiAppKey,
    PUSHER_CHANNELS_APP_SECRET: soketiAppSecret,
    PUSHER_CHANNELS_HOST: "localhost",
    PUSHER_CHANNELS_PORT: soketiPort.toString(),
    PUSHER_CHANNELS_INTERNAL_URL: internalUrl(InternalHost.Soketi, soketiPort),
  }) as const;

export const apiImageTag = `sam-api-playwright:${checkoutId}`;
export const authImageTag = `sam-auth-playwright:${checkoutId}`;

export const apiServiceCredential =
  "playwright-insecure-api-service-credential";

export const relayImageTag = `sam-relay-playwright:${checkoutId}`;
export const relayPort = 5220;

export const postgresUser = "postgres";
export const postgresPassword = "admin";
export const templateDatabase = "template_sam";
export const postgresNetworkAlias = "psql";

export interface StackState {
  readonly postgresHost: string;
  readonly postgresPort: number;
  readonly networkName: string;
  readonly s3Port: number;
  readonly unleashPort: number;
  readonly meilisearchPort: number;
  readonly soketiPort: number;
}

/**
 * Playwright starts the workers after the global setup, with a copy of its
 * environment. Thus the global setup gives the state to the workers in this
 * variable.
 */
const STACK_STATE_VARIABLE = "PLAYWRIGHT_STACK_STATE";

export const writeStackState = (state: StackState) => {
  process.env[STACK_STATE_VARIABLE] = JSON.stringify(state);
};

export const readStackState = (): StackState => {
  const state = process.env[STACK_STATE_VARIABLE];
  if (!state)
    throw new Error(
      `${STACK_STATE_VARIABLE} is not set — the global setup did not run`,
    );
  return JSON.parse(state) as StackState;
};

export const hostDatabaseUrl = (state: StackState, database: string) =>
  `postgresql://${postgresUser}:${postgresPassword}@${state.postgresHost}:${state.postgresPort}/${database}`;

export const containerDatabaseUrl = (database: string) =>
  `postgresql://${postgresUser}:${postgresPassword}@${postgresNetworkAlias}:5432/${database}`;

/**
 * The app validates its environment with non-empty strings for services the
 * test stack doesn't provide (Discord OAuth). Tests must not depend on them.
 * The requests with the bot token go to the Discord mock of the worker.
 *
 * Without the Care Bear Shooter build URL, the flag-released page does not
 * render at all; the Unity build behind it never loads in tests.
 *
 * RSI_BASE_URL points the organization logo scrape at a dead port: creating an
 * organization must never reach out to the real website from a test.
 *
 * The app container gets only the settings of the stack, thus the AWS
 * variables of a developer's `.env` never reach it, and no test sends a
 * notification event to production.
 */
export const appDummyEnvironment = {
  RSI_BASE_URL: "http://localhost:9",
  DISCORD_CLIENT_ID: "playwright-dummy",
  DISCORD_CLIENT_SECRET: "playwright-dummy",
  DISCORD_GUILD_ID: "playwright-dummy",
  DISCORD_TOKEN: "playwright-dummy",
  CARE_BEAR_SHOOTER_BUILD_URL:
    "http://localhost:9/playwright-dummy-care-bear-shooter",
  NEXTAUTH_SECRET: "playwright-insecure-auth-secret",
  /**
   * Throwaway ES256 key so the suite exercises the configured path of the
   * embed authentication (see docs/architecture/embedded-app-authentication.md) rather
   * than the disabled one. Never used outside this stack.
   */
  EMBED_JWT_PRIVATE_KEY:
    "LS0tLS1CRUdJTiBQUklWQVRFIEtFWS0tLS0tCk1JR0hBZ0VBTUJNR0J5cUdTTTQ5QWdFR0NDcUdTTTQ5QXdFSEJHMHdhd0lCQVFRZzhSVWJ1VHIwcjRJUmdNSi8KQ3FxRlRYMnJWQW41ZDBXbjBCbkpxTXFnMFZTaFJBTkNBQVNwTlpuekQxZXh5NkdDMWVBM2xmYWVSam4vRGNpVAptRkxyVnVWZjJTZ3hHZXdkWkRLS3FWMTVteVJoaWxmT1lXcmNRNEYvKzFaTDFDMU9uUDYrVm9ocAotLS0tLUVORCBQUklWQVRFIEtFWS0tLS0tCg==",
  /**
   * The stack has no Grafana: the tests read only the frame URL and its token
   * (see tests/statistics.spec.ts).
   */
  STATISTICS_GRAFANA_URL: "http://127.0.0.1:9",
} as const;

/**
 * The base64 of the JSON Web Key Set that the app publishes at
 * /.well-known/jwks.json for EMBED_JWT_PRIVATE_KEY (see
 * createEmbedJsonWebKeySet() of the app). The key id is the RFC 7638
 * thumbprint: the required members in lexicographic order.
 */
const createJsonWebKeySetBase64 = (base64EncodedPrivateKeyPem: string) => {
  const privateKey = createPrivateKey(
    Buffer.from(base64EncodedPrivateKeyPem, "base64").toString("utf8"),
  );
  const { kty, crv, x, y } = createPublicKey(privateKey).export({
    format: "jwk",
  });
  const keyId = createHash("sha256")
    .update(JSON.stringify({ crv, kty, x, y }))
    .digest("base64url");
  const jsonWebKeySet = {
    keys: [{ kty, crv, x, y, alg: "ES256", use: "sig", kid: keyId }],
  };

  return Buffer.from(JSON.stringify(jsonWebKeySet)).toString("base64");
};

/**
 * Throwaway key of the authentication service. The tests also sign access
 * tokens with it (see fixtures/oauth.ts).
 */
export const authSigningKey =
  "LS0tLS1CRUdJTiBQUklWQVRFIEtFWS0tLS0tCk1JR0hBZ0VBTUJNR0J5cUdTTTQ5QWdFR0NDcUdTTTQ5QXdFSEJHMHdhd0lCQVFRZzhSVWJ1VHIwcjRJUmdNSi8KQ3FxRlRYMnJWQW41ZDBXbjBCbkpxTXFnMFZTaFJBTkNBQVNwTlpuekQxZXh5NkdDMWVBM2xmYWVSam4vRGNpVAptRkxyVnVWZjJTZ3hHZXdkWkRLS3FWMTVteVJoaWxmT1lXcmNRNEYvKzFaTDFDMU9uUDYrVm9ocAotLS0tLUVORCBQUklWQVRFIEtFWS0tLS0tCg==";

/** The public addresses of the services of one worker */
export interface ServiceUrls {
  readonly appBaseUrl: string;
  readonly apiUrl: string;
  readonly authUrl: string;
}

export const serviceUrlEnvironment = ({
  appBaseUrl,
  apiUrl,
  authUrl,
}: ServiceUrls) =>
  ({
    APP_BASE_URL: appBaseUrl,
    API_PUBLIC_URL: apiUrl,
    AUTH_PUBLIC_URL: authUrl,
  }) as const;

/**
 * Environment of the API container of one worker, in addition to the services
 * that it shares with the app (see apps/api/src/env.ts). It has no AWS
 * variables, thus no test sends a notification event to production.
 */
export const apiEnvironment = {
  API_SERVICE_CREDENTIAL: apiServiceCredential,
  DISCORD_GUILD_ID: appDummyEnvironment.DISCORD_GUILD_ID,
  DISCORD_TOKEN: appDummyEnvironment.DISCORD_TOKEN,
  EMBED_JWT_PRIVATE_KEY: appDummyEnvironment.EMBED_JWT_PRIVATE_KEY,
} as const;

/** Environment of the login container (see apps/auth/src/env.ts) */
export const authEnvironment = {
  AUTH_SIGNING_KEYS: authSigningKey,
  AUTH_COOKIE_KEYS: "playwright-insecure-cookie-key-of-32-characters",
  DISCORD_CLIENT_ID: appDummyEnvironment.DISCORD_CLIENT_ID,
  DISCORD_CLIENT_SECRET: appDummyEnvironment.DISCORD_CLIENT_SECRET,
  DISCORD_GUILD_ID: appDummyEnvironment.DISCORD_GUILD_ID,
} as const;

interface RelayEnvironmentOptions {
  readonly databaseName: string;
  /** The base URL of the app of the worker, the origin of its pages */
  readonly appBaseUrl: string;
  /** The name that the app of the worker gives to Unleash as `appName` */
  readonly unleashAppName: string;
}

/**
 * Environment of the relay container of one worker (see
 * apps/relay/src/env.ts). The relay service gets the key set of the app
 * inline, not from the URL of the app (see
 * docs/development/setup-local-machine.md#remote-control-program-relay-service). The
 * relay service and the app of a worker have the same Unleash app name, thus
 * a flag of the worker scope changes both.
 */
export const relayEnvironment = ({
  databaseName,
  appBaseUrl,
  unleashAppName: appName,
}: RelayEnvironmentOptions) =>
  ({
    DATABASE_URL: containerDatabaseUrl(databaseName),
    APP_BASE_URL: appBaseUrl,
    APP_JWKS_BASE64: createJsonWebKeySetBase64(
      appDummyEnvironment.EMBED_JWT_PRIVATE_KEY,
    ),
    PUSHER_CHANNELS_APP_ID: soketiAppId,
    PUSHER_CHANNELS_APP_KEY: soketiAppKey,
    PUSHER_CHANNELS_APP_SECRET: soketiAppSecret,
    PUSHER_CHANNELS_HOST: soketiNetworkAlias,
    PUSHER_CHANNELS_PORT: soketiContainerPort.toString(),
    PUSHER_CHANNELS_MAXIMUM_EVENT_PAYLOAD_KILOBYTES:
      soketiMaximumEventPayloadKilobytes.toString(),
    UNLEASH_SERVER_API_URL: new URL(
      "/api",
      `http://${unleashNetworkAlias}:${unleashContainerPort}`,
    ).href,
    UNLEASH_SERVER_API_TOKEN: unleashBackendToken,
    UNLEASH_APP_NAME: appName,
    // Like the app (see unleashEnvironment)
    UNLEASH_REVALIDATE_SECONDS: "1",
  }) as const;
