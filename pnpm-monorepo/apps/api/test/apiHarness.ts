import {
  createApiClient,
  type ApiCredentials,
} from "@sam-monorepo/api-contract/client";
import { createApplicationUrls } from "@sam-monorepo/application";
import { prisma } from "@sam-monorepo/database";
import type { Prisma } from "@sam-monorepo/database/client";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../../packages/application/test/applicationContext.js";
import { createCitizenWithPermissions } from "../../../packages/application/test/citizensWithPermissions.js";
import { createServer } from "../src/createServer.js";
import { createPendingWork } from "../src/pendingWork.js";

export { TEST_NOW } from "../../../packages/application/test/applicationContext.js";
export { truncateAllTables } from "../../../packages/application/test/database.js";

export const SERVICE_CREDENTIAL = "test-service-credential";

const ONE_HOUR_IN_MILLISECONDS = 60 * 60 * 1000;

/** The public host of the service is the host of the test requests */
export const API_URLS = createApplicationUrls({
  baseUrl: "https://sam.example.com",
  publicUploadBaseUrl: "https://uploads.example.com",
  services: {
    apiBaseUrl: "http://127.0.0.1",
    authBaseUrl: "https://sam-auth.example.com",
  },
});

type StartOptions = Parameters<typeof createTestApplicationContext>[0] & {
  readonly isHealthy?: boolean;
  readonly isMcpServerTurnedOff?: () => boolean;
};

/** The service on a free port, and the client of the app for a session */
export const startApi = async ({
  isHealthy = true,
  isMcpServerTurnedOff = () => false,
  ...contextOptions
}: StartOptions = {}) => {
  const testContext = createTestApplicationContext({
    urls: API_URLS,
    ...contextOptions,
  });
  const pendingWork = createPendingWork(testContext.context.log);
  const server = await createServer({
    context: testContext.context,
    serviceCredential: SERVICE_CREDENTIAL,
    isHealthy: async () => isHealthy,
    pendingWork,
    isMcpServerTurnedOff,
    releaseVersion: "test",
  });
  const baseUrl = await server.listen({ port: 0, host: "127.0.0.1" });

  return {
    ...testContext,
    server,
    pendingWork,
    baseUrl,
    createClient: (
      credentials: Partial<ApiCredentials>,
      requestTimeoutMilliseconds = 5_000,
    ) =>
      createApiClient({
        baseUrl,
        requestTimeoutMilliseconds,
        getCredentials: async () => ({
          serviceCredential: SERVICE_CREDENTIAL,
          sessionToken: null,
          adminMode: false,
          assumedUserId: null,
          ...credentials,
        }),
      }),
  };
};

export type TestApi = Awaited<ReturnType<typeof startApi>>;

interface SessionOptions {
  readonly permissionStrings?: readonly string[];
  readonly user?: Omit<Prisma.UserCreateWithoutCitizenInput, "accounts">;
  readonly expires?: Date;
}

/** A citizen with a user who has the clearance, and a session of the user */
export const createSession = async (
  handle: string,
  {
    permissionStrings = [],
    user = {},
    expires = new Date(TEST_NOW.getTime() + ONE_HOUR_IN_MILLISECONDS),
  }: SessionOptions = {},
) => {
  const { id: citizenId, userId } = await createCitizenWithPermissions(
    handle,
    ["login;manage", ...permissionStrings],
    [],
    {
      user: {
        create: {
          emailVerified: TEST_NOW,
          accounts: {
            create: {
              type: "oauth",
              provider: "discord",
              providerAccountId: `${handle}-discord`,
            },
          },
          ...user,
        },
      },
    },
  );
  if (!userId) throw new Error("The citizen has no user");

  const sessionToken = `${handle}-session-token`;
  await prisma.session.create({ data: { sessionToken, userId, expires } });

  return { citizenId, userId, sessionToken };
};
