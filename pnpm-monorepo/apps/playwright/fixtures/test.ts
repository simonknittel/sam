import {
  test as base,
  expect,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type User } from "@sam-monorepo/database/client";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { GenericContainer, Wait } from "testcontainers";
import {
  getFreePort,
  removeContainer,
  stopProcess,
  waitForHttpOk,
} from "../setup/processes";
import {
  apiEnvironment,
  apiImageTag,
  apiServiceCredential,
  appCacheDirectory,
  appDummyEnvironment,
  appImageTag,
  authEnvironment,
  authImageTag,
  collabImageTag,
  collabJwtSecret,
  collabPort,
  containerDatabaseUrl,
  hostDatabaseUrl,
  InternalHost,
  internalUrl,
  meilisearchEnvironment,
  readStackState,
  relayEnvironment,
  relayImageTag,
  relayPort,
  s3Environment,
  serviceUrlEnvironment,
  soketiEnvironment,
  templateDatabase,
  unleashAppName,
  unleashEnvironment,
  type ServiceUrls,
} from "../setup/stack";
import { startDiscordMock, type DiscordMock } from "./discord-mock";
import { ONE_DAY_MS } from "./factories";
import { startLoginDiscord } from "./login-discord";
import { createMcpClient, type McpTestClient } from "./mcp-client";
import {
  connectClient,
  DESKTOP_COMPANION_CLIENT,
  MCP_CLIENT,
  type ClientConnection,
} from "./oauth";
import { createSearchIndexSynchronizer } from "./search-index";
import type { StackScope } from "./unleash";

interface WorkerStack extends ServiceUrls {
  readonly baseURL: string;
  readonly prisma: PrismaClient;
  readonly collabHttpUrl: string;
  readonly discordMock: DiscordMock;
  readonly unleashAppName: string;
  /** The WebSocket URL of the worker's relay container */
  readonly relayUrl: string;
  readonly synchronizeSearchIndex: () => Promise<void>;
}

interface Fixtures {
  readonly prisma: PrismaClient;
  readonly collabHttpUrl: string;
  readonly discordMock: DiscordMock;
  readonly signIn: (user: Pick<User, "id">) => Promise<void>;
  /**
   * Drops only the session cookie: the admin mode and the wiki clipboard
   * survive the switch.
   */
  readonly switchUser: (user: Pick<User, "id">) => Promise<void>;
  /**
   * Opens a page in a new browser context with a session of the user. A
   * second browser has its own storage, thus it also runs its own browser
   * runtime of the Remote Control Program. The fixture closes the context
   * after the test.
   */
  readonly openSignedInBrowser: (user: Pick<User, "id">) => Promise<Page>;
  /**
   * The WebSocket URL of the worker's relay container (the relay service of
   * the Remote Control Program), for example to find the connections of a
   * browser runtime
   */
  readonly relayUrl: string;
  /**
   * Makes the search index the same as the database. Call it after the
   * factories and before the search: no job does this in the tests.
   */
  readonly synchronizeSearchIndex: () => Promise<void>;
  /** Only effective for users whose `User.role` is ADMIN. */
  readonly enableAdminMode: () => Promise<void>;
  /** Overrides the date (`YYYY-MM-DD`) that the seasonal themes resolve for. */
  readonly setSeasonalDate: (date: string) => Promise<void>;
  readonly stackFlagScope: StackScope;
  /** A new connection of an MCP client. Also signs the user in to the app. */
  readonly authorizeMcpClient: (
    user: Pick<User, "id">,
  ) => Promise<ClientConnection>;
  readonly connectMcpClient: (accessToken: string) => Promise<McpTestClient>;
  /** The same for the desktop companion */
  readonly authorizeDesktopCompanion: (
    user: Pick<User, "id">,
  ) => Promise<ClientConnection>;
  readonly databaseReset: undefined;
}

interface WorkerFixtures {
  readonly stack: WorkerStack;
}

/** next-auth v4 database sessions, unprefixed because the stack is HTTP. */
const SESSION_COOKIE_NAME = "next-auth.session-token";

/** The date override of the seasonal themes (see setSeasonalDate). */
const SEASONAL_DATE_COOKIE_NAME = "seasonal-date";

/**
 * Without the override, the seasonal themes and greetings follow the real date.
 * Thus each browser context starts on this day, which has no theme, and the
 * result of a test does not depend on the day of the run.
 */
const NEUTRAL_SEASONAL_DATE = "2026-06-15";

/**
 * The cookie is a host-only cookie, the same as the cookie of the seasonal
 * theme tool of the admin toolbar. Thus the tool and `setSeasonalDate` replace
 * it.
 */
const setSeasonalDateCookie = (browserContext: BrowserContext, date: string) =>
  browserContext.addCookies([
    {
      name: SEASONAL_DATE_COOKIE_NAME,
      value: date,
      domain: "localhost",
      path: "/",
    },
  ]);

/**
 * Inserts a next-auth database session for the user and sets its cookie in
 * the browser context
 */
const addSessionCookie = async (
  prisma: PrismaClient,
  browserContext: BrowserContext,
  user: Pick<User, "id">,
) => {
  const sessionToken = randomBytes(32).toString("hex");
  await prisma.session.create({
    data: {
      sessionToken,
      userId: user.id,
      expires: new Date(Date.now() + ONE_DAY_MS),
    },
  });

  await browserContext.addCookies([
    {
      name: SESSION_COOKIE_NAME,
      value: sessionToken,
      domain: "localhost",
      path: "/",
    },
  ]);
};

const createPrismaClient = (databaseUrl: string) =>
  new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl }),
  });

/**
 * Concurrent clones of the same template can briefly conflict, hence the retry.
 */
const createWorkerDatabase = async (
  adminDatabaseUrl: string,
  databaseName: string,
) => {
  const adminPrisma = createPrismaClient(adminDatabaseUrl);
  try {
    await expect(() =>
      adminPrisma.$executeRawUnsafe(
        `CREATE DATABASE "${databaseName}" TEMPLATE "${templateDatabase}"`,
      ),
    ).toPass({ intervals: [500, 1_000, 1_500, 2_000], timeout: 10_000 });
  } finally {
    await adminPrisma.$disconnect();
  }
};

const truncateAllTables = async (prisma: PrismaClient) => {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `;
  if (tables.length === 0) return;

  const quotedNames = tables
    .map(({ tablename }) => `"${tablename}"`)
    .join(", ");

  /**
   * The previous test's collab teardown writes (final store, audit event)
   * can race this multi-table TRUNCATE into a deadlock; Postgres picks a
   * victim, which may be us — the standard remedy is to retry.
   */
  await expect(() =>
    prisma.$executeRawUnsafe(`TRUNCATE TABLE ${quotedNames} CASCADE`),
  ).toPass({ intervals: [250, 500], timeout: 5_000 });
};

interface HostContainerOptions {
  readonly name: string;
  readonly imageTag: string;
  readonly environment: Readonly<Record<string, string>>;
  /** Gets a new volume, because the file system is read-only */
  readonly writableDirectory?: string;
}

/**
 * The app, the API service and the authentication service run from their
 * production images, like on the server: with a read-only file system. The host
 * network gives the browser and the containers the same addresses of the stack.
 * The stop sends SIGTERM to the server through `docker run`.
 */
const startHostContainer = ({
  name,
  imageTag,
  environment,
  writableDirectory,
}: HostContainerOptions) =>
  spawn(
    "docker",
    [
      "run",
      "--rm",
      "--name",
      name,
      "--network",
      "host",
      "--read-only",
      ...(writableDirectory ? ["--volume", writableDirectory] : []),
      ...Object.values(InternalHost).flatMap((host) => [
        "--add-host",
        `${host}:127.0.0.1`,
      ]),
      // `--env NAME` takes the value from the environment of the Docker CLI,
      // thus the process list shows no value
      ...Object.keys(environment).flatMap((key) => ["--env", key]),
      imageTag,
    ],
    { env: { ...process.env, ...environment }, stdio: "inherit" },
  );

export const test = base.extend<Fixtures, WorkerFixtures>({
  stack: [
    async ({}, use, workerInfo) => {
      const state = readStackState();
      const databaseName = `worker_${workerInfo.workerIndex}`;

      await createWorkerDatabase(
        hostDatabaseUrl(state, "postgres"),
        databaseName,
      );

      const collabContainer = await new GenericContainer(collabImageTag)
        .withNetworkMode(state.networkName)
        .withEnvironment({
          DATABASE_URL: containerDatabaseUrl(databaseName),
          COLLAB_JWT_SECRET: collabJwtSecret,
        })
        .withExposedPorts(collabPort)
        // An open port only means the socket is bound; /health answers once
        // the server is actually serving requests.
        .withWaitStrategy(Wait.forHttp("/health", collabPort))
        .start();

      const [appPort, apiPort, authPort] = await Promise.all([
        getFreePort(),
        getFreePort(),
        getFreePort(),
      ]);
      const baseURL = `http://localhost:${appPort}`;
      const serviceUrls: ServiceUrls = {
        appBaseUrl: baseURL,
        apiUrl: `http://localhost:${apiPort}`,
        authUrl: `http://localhost:${authPort}`,
      };
      const workerDatabaseUrl = hostDatabaseUrl(state, databaseName);
      const collabHttpUrl = `http://localhost:${collabContainer.getMappedPort(collabPort)}`;
      const discordMock = await startDiscordMock();
      const appName = unleashAppName(workerInfo.workerIndex);

      const relayContainer = await new GenericContainer(relayImageTag)
        .withNetworkMode(state.networkName)
        .withEnvironment(
          relayEnvironment({
            databaseName,
            appBaseUrl: baseURL,
            unleashAppName: appName,
          }),
        )
        .withExposedPorts(relayPort)
        .withWaitStrategy(Wait.forHttp("/health", relayPort))
        .start();

      const relayUrl = `ws://localhost:${relayContainer.getMappedPort(relayPort)}`;

      const prisma = createPrismaClient(workerDatabaseUrl);
      const loginDiscord = await startLoginDiscord(prisma);

      /** The app and the API service use the same services */
      const sharedEnvironment = {
        ...s3Environment(state.s3Port),
        ...unleashEnvironment(state.unleashPort, appName),
        ...soketiEnvironment(state.soketiPort),
        ...meilisearchEnvironment(state, workerInfo.workerIndex),
        ...serviceUrlEnvironment(serviceUrls),
        DATABASE_URL: workerDatabaseUrl,
        COLLAB_URL: `ws://localhost:${collabContainer.getMappedPort(collabPort)}`,
        COLLAB_INTERNAL_URL: internalUrl(
          InternalHost.Collab,
          collabContainer.getMappedPort(collabPort),
        ),
        COLLAB_JWT_SECRET: collabJwtSecret,
        RELAY_URL: relayUrl,
        RELAY_INTERNAL_URL: internalUrl(
          InternalHost.Relay,
          relayContainer.getMappedPort(relayPort),
        ),
        DISCORD_API_BASE_URL: discordMock.baseUrl,
      };

      const createContainerName = (host: string) =>
        `sam-${host}-playwright-${process.pid}-${workerInfo.workerIndex}`;
      const hosts = [
        {
          name: createContainerName("app"),
          imageTag: appImageTag,
          healthUrl: baseURL,
          writableDirectory: appCacheDirectory,
          environment: {
            ...appDummyEnvironment,
            ...sharedEnvironment,
            NEXTAUTH_URL: baseURL,
            API_URL: internalUrl(InternalHost.Api, apiPort),
            API_SERVICE_CREDENTIAL: apiServiceCredential,
            PORT: appPort.toString(),
          },
        },
        {
          name: createContainerName("api"),
          imageTag: apiImageTag,
          healthUrl: `${serviceUrls.apiUrl}/health`,
          environment: {
            ...apiEnvironment,
            ...sharedEnvironment,
            PORT: apiPort.toString(),
          },
        },
        {
          name: createContainerName("auth"),
          imageTag: authImageTag,
          healthUrl: `${serviceUrls.authUrl}/health`,
          environment: {
            ...authEnvironment,
            ...unleashEnvironment(state.unleashPort, appName),
            ...serviceUrlEnvironment(serviceUrls),
            DATABASE_URL: workerDatabaseUrl,
            DISCORD_API_BASE_URL: loginDiscord.apiBaseUrl,
            DISCORD_AUTHORIZATION_URL: loginDiscord.authorizationUrl,
            PORT: authPort.toString(),
          },
        },
      ].map((options) => ({ ...options, child: startHostContainer(options) }));

      try {
        await Promise.all(
          hosts.map(({ healthUrl, child }) => waitForHttpOk(healthUrl, child)),
        );

        const synchronizeSearchIndex = createSearchIndexSynchronizer({
          prisma,
          state,
          workerIndex: workerInfo.workerIndex,
        });
        // A search without an index fails
        await synchronizeSearchIndex();

        await use({
          ...serviceUrls,
          baseURL,
          prisma,
          collabHttpUrl,
          discordMock,
          unleashAppName: appName,
          relayUrl,
          synchronizeSearchIndex,
        });
      } finally {
        await Promise.all(
          hosts.map(async ({ name, child }) => {
            await stopProcess(child);
            await removeContainer(name);
          }),
        );
        await prisma.$disconnect();
        await relayContainer.stop();
        await collabContainer.stop();
        await loginDiscord.close();
        await discordMock.close();
      }
    },
    { scope: "worker", timeout: 240_000 },
  ],

  baseURL: async ({ stack }, use) => {
    await use(stack.baseURL);
  },

  context: async ({ context }, use) => {
    await setSeasonalDateCookie(context, NEUTRAL_SEASONAL_DATE);
    await use(context);
  },

  prisma: async ({ stack }, use) => {
    await use(stack.prisma);
  },

  collabHttpUrl: async ({ stack }, use) => {
    await use(stack.collabHttpUrl);
  },

  discordMock: async ({ stack }, use) => {
    await use(stack.discordMock);
  },

  databaseReset: [
    async ({ stack }, use) => {
      await truncateAllTables(stack.prisma);
      stack.discordMock.reset();
      await use(undefined);
    },
    { auto: true },
  ],

  relayUrl: async ({ stack }, use) => {
    await use(stack.relayUrl);
  },

  synchronizeSearchIndex: async ({ stack }, use) => {
    await use(stack.synchronizeSearchIndex);
  },

  signIn: async ({ stack, context }, use) => {
    await use((user) => addSessionCookie(stack.prisma, context, user));
  },

  openSignedInBrowser: async (
    { browser, stack, viewport, contextOptions },
    use,
  ) => {
    const browserContexts: BrowserContext[] = [];

    await use(async (user) => {
      const browserContext = await browser.newContext({
        ...contextOptions,
        baseURL: stack.baseURL,
        viewport,
      });
      browserContexts.push(browserContext);

      await setSeasonalDateCookie(browserContext, NEUTRAL_SEASONAL_DATE);
      await addSessionCookie(stack.prisma, browserContext, user);
      return browserContext.newPage();
    });

    await Promise.all(
      browserContexts.map((browserContext) => browserContext.close()),
    );
  },

  switchUser: async ({ context, signIn }, use) => {
    await use(async (user) => {
      await context.clearCookies({ name: SESSION_COOKIE_NAME });
      await signIn(user);
    });
  },

  enableAdminMode: async ({ context }, use) => {
    await use(async () => {
      await context.addCookies([
        { name: "enable_admin", value: "1", domain: "localhost", path: "/" },
      ]);
    });
  },

  stackFlagScope: async ({ stack }, use) => {
    await use({ appName: stack.unleashAppName });
  },

  authorizeMcpClient: async ({ stack, signIn }, use) => {
    await use(async (user) => {
      await signIn(user);
      return connectClient(stack.prisma, stack, user, MCP_CLIENT);
    });
  },

  authorizeDesktopCompanion: async ({ stack, signIn }, use) => {
    await use(async (user) => {
      await signIn(user);
      return connectClient(stack.prisma, stack, user, DESKTOP_COMPANION_CLIENT);
    });
  },

  connectMcpClient: async ({ stack }, use) => {
    const clients: McpTestClient[] = [];

    await use(async (accessToken) => {
      const client = await createMcpClient({
        apiUrl: stack.apiUrl,
        accessToken,
      });
      clients.push(client);
      return client;
    });

    await Promise.all(clients.map((client) => client.close()));
  },

  setSeasonalDate: async ({ context }, use) => {
    await use((date) => setSeasonalDateCookie(context, date));
  },
});

export { expect };
