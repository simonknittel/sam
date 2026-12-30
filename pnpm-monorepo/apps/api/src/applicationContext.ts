import { trace } from "@opentelemetry/api";
import {
  createApplicationUrls,
  type ApplicationContext,
  type Logger,
} from "@sam-monorepo/application";
import { createChangelogSource } from "@sam-monorepo/changelog";
import { readChangelogEntries } from "@sam-monorepo/changelog/node";
import { prisma } from "@sam-monorepo/database";
import {
  DEFAULT_SEARCH_INDEX_PREFIX,
  KillSwitchUnleashFlag,
  resolvePublicUploadBaseUrl,
} from "@sam-monorepo/domain";
import {
  createCollabClient,
  createConfiguredS3Storage,
  createDiscordGateway,
  createEventBridgeClient,
  createEventBridgeEmailRequester,
  createEventBridgeEmitter,
  createEventBridgeNotificationTrigger,
  createMeilisearchClient,
  createMeilisearchSearchEngine,
  createPrismaAuditWriter,
  createPusherClient,
  createPusherRealtimeServer,
  createRelayClient,
  createRemoteKeySet,
  createSigningKeyReader,
  getPusherServerAddress,
  isDatabaseAvailable,
  type UnleashFlags,
} from "@sam-monorepo/infrastructure";
import type { ApiEnvironment } from "./env.js";
import type { PendingWork } from "./pendingWork.js";

/** The source of the events for the Lambda functions */
const EVENT_SOURCE = "Api";

interface ApiApplicationContextOptions {
  readonly environment: ApiEnvironment;
  readonly log: Logger;
  readonly pendingWork: PendingWork;
  readonly flags: UnleashFlags;
}

export interface ApiApplicationContext {
  readonly context: ApplicationContext;
  /** True when the database answers a cheap query in time */
  readonly isDatabaseAvailable: () => Promise<boolean>;
  readonly disconnectDatabase: () => Promise<void>;
}

const createEmitter = (environment: ApiEnvironment, log: Logger) => {
  const {
    AWS_ACCESS_KEY_ID: accessKeyId,
    AWS_SECRET_ACCESS_KEY: secretAccessKey,
  } = environment;

  return createEventBridgeEmitter({
    client:
      accessKeyId && secretAccessKey
        ? createEventBridgeClient({
            credentials: { accessKeyId, secretAccessKey },
          })
        : null,
    eventBusArn: environment.AWS_EVENT_BUS_ARN,
    log,
  });
};

const createCollab = ({
  COLLAB_URL: url,
  COLLAB_INTERNAL_URL: internalUrl,
  COLLAB_JWT_SECRET: jwtSecret,
}: ApiEnvironment): ApplicationContext["collab"] =>
  url && jwtSecret
    ? createCollabClient({
        url: internalUrl ?? url,
        jwtSecret,
        // The caller waits for the replace
        replaceTimeoutMilliseconds: 15_000,
      })
    : null;

const createRealtimeServer = (environment: ApiEnvironment) =>
  createPusherRealtimeServer({
    client: createPusherClient({
      appId: environment.PUSHER_CHANNELS_APP_ID,
      key: environment.PUSHER_CHANNELS_APP_KEY,
      secret: environment.PUSHER_CHANNELS_APP_SECRET,
      ...getPusherServerAddress({
        host: environment.PUSHER_CHANNELS_HOST,
        port: environment.PUSHER_CHANNELS_PORT,
        securePort: environment.PUSHER_CHANNELS_SECURE_PORT,
        internalUrl: environment.PUSHER_CHANNELS_INTERNAL_URL,
      }),
      timeoutMilliseconds: 5_000,
    }),
  });

const createSearchEngine = (
  environment: ApiEnvironment,
  flags: UnleashFlags,
): ApplicationContext["searchEngine"] => {
  const { MEILISEARCH_URL: url, MEILISEARCH_SEARCH_KEY: apiKey } = environment;
  if (!url || !apiKey) return null;

  return createMeilisearchSearchEngine({
    request: createMeilisearchClient({
      url,
      apiKey,
      // The caller waits for the hits
      requestTimeoutMilliseconds: 5_000,
    }),
    indexPrefix:
      environment.MEILISEARCH_INDEX_PREFIX ?? DEFAULT_SEARCH_INDEX_PREFIX,
    isMeaningEnabled: async () =>
      environment.MEILISEARCH_DISABLE_MEANING !== "1" &&
      !flags.isEnabled(KillSwitchUnleashFlag.DisableSearchByMeaning),
  });
};

/**
 * The composition root of the service: the only module of the service that
 * uses the Prisma client (see `boundaries.test.ts`). A port that no use case of
 * the routes and of the MCP tools needs is null.
 */
export const createApiApplicationContext = ({
  environment,
  log,
  pendingWork,
  flags,
}: ApiApplicationContextOptions): ApiApplicationContext => {
  const tracer = trace.getTracer("sam-api");
  const emitEvents = createEmitter(environment, log);
  const signingKey = createSigningKeyReader(environment.EMBED_JWT_PRIVATE_KEY);
  const urls = createApplicationUrls({
    baseUrl: environment.APP_BASE_URL,
    publicUploadBaseUrl: resolvePublicUploadBaseUrl(environment.S3_PUBLIC_URL),
    services: {
      apiBaseUrl: environment.API_PUBLIC_URL,
      authBaseUrl: environment.AUTH_PUBLIC_URL,
    },
  });

  return {
    context: {
      prisma,
      audit: createPrismaAuditWriter({
        prisma,
        log,
        defer: pendingWork.start,
      }),
      notifications: createEventBridgeNotificationTrigger({
        emitEvents,
        source: EVENT_SOURCE,
        log,
        defer: pendingWork.start,
      }),
      email: createEventBridgeEmailRequester({
        emitEvents,
        source: EVENT_SOURCE,
      }),
      log,
      tracer,
      now: () => new Date(),
      changelog: createChangelogSource({
        entries: readChangelogEntries(),
        baseUrl: urls.baseUrl,
      }),
      liveChangelog: null,
      collab: createCollab(environment),
      realtime: createRealtimeServer(environment),
      discord: createDiscordGateway({
        apiBaseUrl: environment.DISCORD_API_BASE_URL,
        botToken: environment.DISCORD_TOKEN,
        guildId: environment.DISCORD_GUILD_ID,
        userAgent: `DiscordBot (${environment.APP_BASE_URL}, ${environment.COMMIT_SHA ?? "0.0.0"})`,
        // The caller waits for a publication, like in the app
        requestTimeoutMilliseconds: 10_000,
        rateLimitRetry: { maximumRetryCount: 1, maximumWaitSeconds: 5 },
        log,
        tracer,
      }),
      storage: createConfiguredS3Storage({
        endpoint: environment.S3_ENDPOINT,
        accountId: environment.S3_ACCOUNT_ID,
        accessKeyId: environment.S3_ACCESS_KEY_ID,
        secretAccessKey: environment.S3_SECRET_ACCESS_KEY,
        bucketName: environment.S3_BUCKET_NAME,
      }),
      images: null,
      searchEngine: createSearchEngine(environment, flags),
      searchIndex: null,
      urls,
      signingKey,
      clientMetadata: null,
      isRemoteControlProgramTurnedOff: async () =>
        flags.isEnabled(KillSwitchUnleashFlag.DisableRemoteControlProgram),
      relay: environment.RELAY_URL
        ? createRelayClient({
            url: environment.RELAY_URL,
            internalUrl: environment.RELAY_INTERNAL_URL,
            signingKey,
            issuer: urls.issuer,
            requestTimeoutMilliseconds: 5_000,
            log,
            defer: pendingWork.start,
          })
        : null,
      connectionTokenVerificationKey: null,
      accessTokenVerificationKey: createRemoteKeySet(
        new URL(
          environment.AUTH_JWKS_URL ??
            new URL("/.well-known/jwks.json", environment.AUTH_PUBLIC_URL),
        ),
      ),
    },
    isDatabaseAvailable: () => isDatabaseAvailable(prisma),
    disconnectDatabase: () => prisma.$disconnect(),
  };
};
