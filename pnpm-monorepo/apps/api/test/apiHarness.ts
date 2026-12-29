import { createApiClient } from "@sam-monorepo/api-contract/client";
import {
  ApiRequestHeader,
  BEARER_PREFIX,
} from "@sam-monorepo/api-contract/routes";
import { prisma } from "@sam-monorepo/database";
import type { Prisma } from "@sam-monorepo/database/client";
import type { FastifyInstance } from "fastify";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../../packages/application/test/applicationContext.js";
import { createCitizenWithPermissions } from "../../../packages/application/test/citizensWithPermissions.js";
import { createServer } from "../src/createServer.js";

export { TEST_NOW } from "../../../packages/application/test/applicationContext.js";
export { truncateAllTables } from "../../../packages/application/test/database.js";

const SERVICE_CREDENTIAL = "test-service-credential";

const ONE_HOUR_IN_MILLISECONDS = 60 * 60 * 1000;

interface ClientOptions {
  readonly sessionToken?: string;
  readonly adminMode?: boolean;
  readonly assumedUserId?: string;
  readonly serviceCredential?: string;
}

/** The service on a free port, and the client of the app for a session */
export const startApi = async () => {
  const testContext = createTestApplicationContext();
  const server: FastifyInstance = await createServer({
    context: testContext.context,
    serviceCredential: SERVICE_CREDENTIAL,
    isHealthy: async () => true,
  });
  const baseUrl = await server.listen({ port: 0, host: "127.0.0.1" });

  return {
    ...testContext,
    server,
    baseUrl,
    createClient: ({
      sessionToken,
      adminMode = false,
      assumedUserId,
      serviceCredential = SERVICE_CREDENTIAL,
    }: ClientOptions) =>
      createApiClient({
        baseUrl,
        requestTimeoutMilliseconds: 5_000,
        getHeaders: async () => ({
          [ApiRequestHeader.ServiceCredential]: serviceCredential,
          ...(sessionToken !== undefined && {
            [ApiRequestHeader.Authorization]: `${BEARER_PREFIX}${sessionToken}`,
          }),
          ...(adminMode && { [ApiRequestHeader.AdminMode]: "true" }),
          ...(assumedUserId !== undefined && {
            [ApiRequestHeader.AssumedUserId]: assumedUserId,
          }),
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
