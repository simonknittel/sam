import { trace } from "@opentelemetry/api";
import {
  createApplicationUrls,
  type ApplicationContext,
  type Logger,
} from "@sam-monorepo/application";
import { prisma } from "@sam-monorepo/database";
import {
  createClientMetadataFetcher,
  createPrismaAuditWriter,
  isDatabaseAvailable,
} from "@sam-monorepo/infrastructure";
import type { AuthEnvironment } from "./env.js";
import { keepLastDocuments } from "./keepLastDocuments.js";

interface AuthApplicationContextOptions {
  readonly environment: AuthEnvironment;
  readonly log: Logger;
  readonly isRemoteControlProgramTurnedOff: () => Promise<boolean>;
}

export interface AuthApplicationContext {
  readonly context: ApplicationContext;
  /** True when the database answers a cheap query in time */
  readonly isDatabaseAvailable: () => Promise<boolean>;
  readonly disconnectDatabase: () => Promise<void>;
}

const notAvailable = (port: string) => async () => {
  throw new Error(`The authentication service has no ${port}`);
};

/**
 * The composition root of the service: the only module of the service that
 * uses the Prisma client (see `boundaries.test.ts`). A port that no use case of
 * the login needs is null.
 */
export const createAuthApplicationContext = ({
  environment,
  log,
  isRemoteControlProgramTurnedOff,
}: AuthApplicationContextOptions): AuthApplicationContext => ({
  context: {
    prisma,
    audit: createPrismaAuditWriter({ prisma, log }),
    notifications: { trigger: notAvailable("notifications") },
    email: { request: notAvailable("emails") },
    log,
    tracer: trace.getTracer("sam-auth"),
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
      publicUploadBaseUrl: "",
      services: {
        apiBaseUrl: environment.API_PUBLIC_URL,
        authBaseUrl: environment.AUTH_PUBLIC_URL,
      },
    }),
    // The library signs the access tokens
    signingKey: async () => null,
    clientMetadata: keepLastDocuments(createClientMetadataFetcher(), log),
    isRemoteControlProgramTurnedOff,
    relay: null,
    connectionTokenVerificationKey: null,
    accessTokenVerificationKey: null,
  },
  isDatabaseAvailable: () => isDatabaseAvailable(prisma),
  disconnectDatabase: () => prisma.$disconnect(),
});
