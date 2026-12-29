import "server-only";

import { env } from "@/env";
import { listChangelogEntriesAsMarkdown } from "@/modules/changelog/utils/listChangelogEntriesAsMarkdown";
import { listTrackedChangelogEntries } from "@/modules/changelog/utils/listTrackedChangelogEntries";
import { getBrowserSettings } from "@/modules/common/utils/getBrowserSettings";
import { getEmbedSigningKey } from "@/modules/embed-authentication/utils/getEmbedSigningKey";
import { emitEvents } from "@/modules/eventbridge/utils";
import { log } from "@/modules/logging";
import { channelsClient } from "@/modules/pusher/utils/channelsClient";
import { isSearchByMeaningEnabled } from "@/modules/search/utils/isSearchByMeaningEnabled";
import { getTracer } from "@/modules/tracing/utils/getTracer";
import {
  createApplicationUrls,
  type ApplicationContext,
} from "@sam-monorepo/application";
import { prisma } from "@sam-monorepo/database";
import { DEFAULT_SEARCH_INDEX_PREFIX } from "@sam-monorepo/domain";
import {
  createClientMetadataFetcher,
  createCollabClient,
  createConfiguredS3Storage,
  createDiscordGateway,
  createEventBridgeEmailRequester,
  createEventBridgeNotificationTrigger,
  createMeilisearchClient,
  createMeilisearchSearchEngine,
  createPrismaAuditWriter,
  createPusherRealtimeServer,
  createRelayClient,
} from "@sam-monorepo/infrastructure";
import { after } from "next/server";
import { isRemoteControlProgramTurnedOff } from "./isRemoteControlProgramTurnedOff";
import { sharpImageReader } from "./sharpImageReader";

/** For a route handler that needs only the URLs, not the other ports */
export const getApplicationUrls = (): ApplicationContext["urls"] =>
  createApplicationUrls({
    baseUrl: env.APP_BASE_URL,
    publicUploadBaseUrl: getBrowserSettings().publicUploadBaseUrl,
  });

// The emitter has its own span, thus the two ports need no span of their own
const createApplicationContext = (): ApplicationContext => ({
  prisma,
  // The response does not wait for the audit events and the notifications
  audit: createPrismaAuditWriter({ prisma, log, defer: after }),
  notifications: createEventBridgeNotificationTrigger({
    emitEvents,
    source: "App",
    log,
    defer: after,
  }),
  email: createEventBridgeEmailRequester({ emitEvents, source: "App" }),
  log,
  tracer: getTracer(),
  now: () => new Date(),
  changelog: {
    list: listChangelogEntriesAsMarkdown,
    listTrackedEntries: listTrackedChangelogEntries,
  },
  liveChangelog: null,
  // The condition of `getWikiCollabUrl()`
  collab:
    env.COLLAB_URL && env.COLLAB_JWT_SECRET
      ? createCollabClient({
          url: env.COLLAB_INTERNAL_URL ?? env.COLLAB_URL,
          jwtSecret: env.COLLAB_JWT_SECRET,
          // A replace runs in an interactive request, thus a hanging collab
          // server must not hold the request open for long
          replaceTimeoutMilliseconds: 15_000,
        })
      : null,
  realtime: channelsClient
    ? createPusherRealtimeServer({ client: channelsClient })
    : null,
  discord: createDiscordGateway({
    apiBaseUrl: env.DISCORD_API_BASE_URL,
    botToken: env.DISCORD_TOKEN,
    guildId: env.DISCORD_GUILD_ID,
    userAgent: `DiscordBot (${env.APP_BASE_URL}, ${env.COMMIT_SHA ?? "0.0.0"})`,
    // A publish runs in an interactive request, thus a hanging Discord must
    // not hold the request open for long
    requestTimeoutMilliseconds: 10_000,
    // One short wait is enough for the low volume of a publish. A longer wait
    // is a failure, and the request does not block further.
    rateLimitRetry: { maximumRetryCount: 1, maximumWaitSeconds: 5 },
    log,
    tracer: getTracer(),
  }),
  storage: createConfiguredS3Storage({
    endpoint: env.S3_ENDPOINT,
    accountId: env.S3_ACCOUNT_ID,
    accessKeyId: env.S3_ACCESS_KEY_ID,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    bucketName: env.S3_BUCKET_NAME,
  }),
  images: sharpImageReader,
  searchEngine:
    env.MEILISEARCH_URL && env.MEILISEARCH_SEARCH_KEY
      ? createMeilisearchSearchEngine({
          request: createMeilisearchClient({
            url: env.MEILISEARCH_URL,
            apiKey: env.MEILISEARCH_SEARCH_KEY,
            // The user waits for the hits
            requestTimeoutMilliseconds: 5_000,
          }),
          indexPrefix:
            env.MEILISEARCH_INDEX_PREFIX ?? DEFAULT_SEARCH_INDEX_PREFIX,
          isMeaningEnabled: isSearchByMeaningEnabled,
        })
      : null,
  // Only the index job writes the search index
  searchIndex: null,
  urls: getApplicationUrls(),
  // The embed tokens, the access tokens, the connection tokens of the Remote
  // Control Program and the requests to the relay service use the same key
  signingKey: getEmbedSigningKey,
  clientMetadata: createClientMetadataFetcher(),
  allowInsecureLoopbackClientIds:
    env.OAUTH_ALLOW_INSECURE_LOOPBACK_CLIENT_IDS === "1",
  isRemoteControlProgramTurnedOff,
  relay: env.RELAY_URL
    ? createRelayClient({
        url: env.RELAY_URL,
        internalUrl: env.RELAY_INTERNAL_URL,
        signingKey: getEmbedSigningKey,
        issuer: getApplicationUrls().issuer,
        // A ban runs in an interactive request, thus a hanging relay service
        // must not hold the request open for long
        requestTimeoutMilliseconds: 5_000,
        log,
        defer: after,
      })
    : null,
  // The app verifies the connection tokens with its own signing key
  connectionTokenVerificationKey: null,
  accessTokenVerificationKey: null,
});

/**
 * The environment does not change while the process runs, thus the contexts
 * are built one time. The key of `signingKey` loads on its first call.
 */
let context: ApplicationContext | undefined;
let mcpContext: ApplicationContext | undefined;
let afterResponseContext: ApplicationContext | undefined;

export const getApplicationContext = () =>
  (context ??= createApplicationContext());

/**
 * Only for work that already runs after the response (`after()`): the
 * notification trigger waits for the send and throws a failure, thus the use
 * case knows about it (for example `sendDueFleetUpdateReminder()`).
 */
export const getAfterResponseApplicationContext = () =>
  (afterResponseContext ??= {
    ...getApplicationContext(),
    notifications: createEventBridgeNotificationTrigger({
      emitEvents,
      source: "App",
      log,
    }),
  });

/**
 * Only for the MCP endpoint. The OAuth endpoints and the consent page use
 * `getApplicationContext()`. The context has the live Discord gateway: the MCP
 * tools do not write to Discord only because they give no app-only option.
 */
export const getMcpApplicationContext = () =>
  (mcpContext ??= {
    ...getApplicationContext(),
    audit: createPrismaAuditWriter({
      prisma,
      log,
      triggeredViaMcp: true,
      defer: after,
    }),
  });
