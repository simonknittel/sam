import { createHash, createPrivateKey, createPublicKey } from "node:crypto";
import path from "node:path";

export const monorepoRoot = path.resolve(__dirname, "..", "..", "..");
export const appDirectory = path.join(monorepoRoot, "apps", "app");

/**
 * Unique per checkout, thus parallel worktrees do not overwrite each other's
 * images between the build and the start of the containers, and do not use
 * the same host port.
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
   * Each worker has 4 connection pools with a maximum of 10 connections: the
   * app, the relay service, the collab service and the fixtures. With many
   * workers, the default of 100 is not sufficient: Postgres then refuses
   * connections, and tests fail at random.
   */
  "-c",
  "max_connections=500",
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

export const meilisearchUrl = (state: Pick<StackState, "meilisearchPort">) =>
  `http://127.0.0.1:${state.meilisearchPort}`;

export const meilisearchEnvironment = (
  state: Pick<StackState, "meilisearchPort">,
  workerIndex: number,
) =>
  ({
    MEILISEARCH_URL: meilisearchUrl(state),
    MEILISEARCH_SEARCH_KEY: meilisearchMasterKey,
    MEILISEARCH_INDEX_PREFIX: meilisearchIndexPrefix(workerIndex),
    // The language model is too large for the tests
    MEILISEARCH_DISABLE_MEANING: "1",
  }) as const;

export const collabImageTag = `sam-collab-playwright:${checkoutId}`;

export const collabJwtSecret = "playwright-insecure-collab-secret";
export const collabPort = 5210;

/** Same pinned image as compose.yml (realtime server, Pusher protocol). */
export const soketiImage =
  "quay.io/soketi/soketi:1.6.1-16-distroless@sha256:22486a3b4ac387a3c7ee97963cccf5189d38c0a54b0d75f10c0881d60437a77a";

export const soketiContainerPort = 6001;
/** Network alias of the Soketi container, resolvable by the relay containers. */
export const soketiNetworkAlias = "soketi";

/**
 * The host port of Soketi. The build of the app inlines the port of the
 * browser client (NEXT_PUBLIC_PUSHER_CHANNELS_PORT), thus a random port does
 * not work with PLAYWRIGHT_SKIP_BUILD=1. The port is fixed for each checkout.
 * The range 20000 to 29999 is below the ephemeral ports of Linux and macOS,
 * and the dev stack (compose.yml) uses no port in it.
 */
export const soketiHostPort =
  20_000 + (Number.parseInt(checkoutId.slice(0, 8), 16) % 10_000);

/**
 * The largest event that Soketi accepts, in kilobytes. The default of the
 * Soketi version, set explicitly like in compose.yml. The relay containers
 * get the same value.
 */
export const soketiMaximumEventPayloadKilobytes = 100;

/**
 * One Soketi app for all workers: the build of the app inlines the app key,
 * and all workers use one build. The workers do not get the events of other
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

/**
 * Pusher environment of the app, for the build and for each worker. The
 * build inlines the NEXT_PUBLIC_ variables (also into the server code), thus
 * the app must never take them from the developer `.env`: that file points
 * at the Soketi of the dev stack. The empty secure port wins over a value of
 * the file (see appDummyEnvironment).
 */
export const soketiEnvironment = {
  NEXT_PUBLIC_PUSHER_CHANNELS_APP_ID: soketiAppId,
  NEXT_PUBLIC_PUSHER_CHANNELS_APP_KEY: soketiAppKey,
  NEXT_PUBLIC_PUSHER_CHANNELS_HOST: "localhost",
  NEXT_PUBLIC_PUSHER_CHANNELS_PORT: soketiHostPort.toString(),
  NEXT_PUBLIC_PUSHER_CHANNELS_SECURE_PORT: "",
  PUSHER_CHANNELS_APP_SECRET: soketiAppSecret,
} as const;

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
 * The Care Bear Shooter build URL is a NEXT_PUBLIC_ variable, so it must be
 * present at build time for the flag-released page to render at all; the Unity
 * build behind it never loads in tests.
 *
 * RSI_BASE_URL points the organization logo scrape at a dead port: creating an
 * organization must never reach out to the real website from a test.
 *
 * The AWS variables of a developer's `.env` point at the production event bus,
 * and `next start` loads that file. An empty value here wins over the file
 * (Next never overrides a variable which the process already has), and the app
 * treats an empty value as unset, thus the EventBridge client stays off and no
 * test sends a notification event to production.
 */
export const appDummyEnvironment = {
  /**
   * The zone of the production server (Vercel). Without it, the app takes
   * the zone of the machine, and a bug that reads a time in the server zone
   * shows only in CI.
   */
  TZ: "UTC",
  AWS_ACCESS_KEY_ID: "",
  AWS_SECRET_ACCESS_KEY: "",
  AWS_EVENT_BUS_ARN: "",
  RSI_BASE_URL: "http://localhost:9",
  /**
   * The issuer and the resource of the OAuth server come from this URL, and
   * the build inlines it. Without this value, the build takes the value of
   * the developer `.env`. The workers listen on other ports, but the host
   * check of the MCP endpoint ignores the port.
   */
  NEXT_PUBLIC_BASE_URL: "http://localhost:3000",
  DISCORD_CLIENT_ID: "playwright-dummy",
  DISCORD_CLIENT_SECRET: "playwright-dummy",
  DISCORD_GUILD_ID: "playwright-dummy",
  DISCORD_TOKEN: "playwright-dummy",
  NEXT_PUBLIC_CARE_BEAR_SHOOTER_BUILD_URL:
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
  /**
   * The test client of the MCP tests serves its Client ID Metadata Document
   * on the local machine with plain HTTP (see fixtures/cimd-server.ts and
   * docs/architecture/mcp-server.md). The same key as above signs the access tokens.
   */
  OAUTH_ALLOW_INSECURE_LOOPBACK_CLIENT_IDS: "1",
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
    APP_BASE_URL: appDummyEnvironment.NEXT_PUBLIC_BASE_URL,
    APP_ORIGIN: new URL(appBaseUrl).origin,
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
