import { trace } from "@opentelemetry/api";
import {
  createApplicationUrls,
  type ApplicationContext,
  type Logger,
} from "@sam-monorepo/application";
import { prisma } from "@sam-monorepo/database";
import {
  createEventBridgeClient,
  createEventBridgeEmailRequester,
  createEventBridgeEmitter,
  createEventBridgeNotificationTrigger,
  createPrismaAuditWriter,
  isDatabaseAvailable,
} from "@sam-monorepo/infrastructure";
import type { BackgroundWork } from "./backgroundWork.js";
import type { ApiEnvironment } from "./env.js";

/** The source of the events for the Lambda functions */
const EVENT_SOURCE = "Api";

interface ApiApplicationContextOptions {
  readonly environment: ApiEnvironment;
  readonly log: Logger;
  readonly backgroundWork: BackgroundWork;
}

export interface ApiApplicationContext {
  readonly context: ApplicationContext;
  /** True when the database answers a cheap query in time */
  readonly isDatabaseAvailable: () => Promise<boolean>;
  readonly disconnectDatabase: () => Promise<void>;
}

/**
 * The composition root of the service: the only module of the service that
 * uses the Prisma client (see `boundaries.test.ts`). A port that no use case of
 * the routes needs is null.
 */
export const createApiApplicationContext = ({
  environment,
  log,
  backgroundWork,
}: ApiApplicationContextOptions): ApiApplicationContext => {
  const {
    AWS_ACCESS_KEY_ID: accessKeyId,
    AWS_SECRET_ACCESS_KEY: secretAccessKey,
  } = environment;
  const emitEvents = createEventBridgeEmitter({
    client:
      accessKeyId && secretAccessKey
        ? createEventBridgeClient({
            credentials: { accessKeyId, secretAccessKey },
          })
        : null,
    eventBusArn: environment.AWS_EVENT_BUS_ARN,
    log,
  });

  return {
    context: {
      prisma,
      audit: createPrismaAuditWriter({
        prisma,
        log,
        defer: backgroundWork.start,
      }),
      notifications: createEventBridgeNotificationTrigger({
        emitEvents,
        source: EVENT_SOURCE,
        log,
        defer: backgroundWork.start,
      }),
      email: createEventBridgeEmailRequester({
        emitEvents,
        source: EVENT_SOURCE,
      }),
      log,
      tracer: trace.getTracer("sam-api"),
      now: () => new Date(),
      changelog: null,
      liveChangelog: null,
      collab: null,
      realtime: null,
      discord: null,
      storage: null,
      images: null,
      searchEngine: null,
      searchIndex: null,
      urls: createApplicationUrls({
        baseUrl: environment.APP_BASE_URL,
        // No route gives an upload. With an empty base, `getPublicUploadUrl()` throws, thus a wrong use fails.
        publicUploadBaseUrl: "",
      }),
      signingKey: async () => null,
      clientMetadata: null,
      allowInsecureLoopbackClientIds: false,
      isRemoteControlProgramTurnedOff: async () => false,
      relay: null,
      connectionTokenVerificationKey: null,
    },
    isDatabaseAvailable: () => isDatabaseAvailable(prisma),
    disconnectDatabase: () => prisma.$disconnect(),
  };
};
