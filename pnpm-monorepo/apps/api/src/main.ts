import { KillSwitchUnleashFlag } from "@sam-monorepo/domain";
import {
  createUnleashFlags,
  stopOnSignal,
  type HostProcess,
} from "@sam-monorepo/infrastructure";
import type { Telemetry } from "@sam-monorepo/infrastructure/service";
import { createApiApplicationContext } from "./applicationContext.js";
import { createServer } from "./createServer.js";
import type { ApiEnvironment } from "./env.js";
import { createPendingWork } from "./pendingWork.js";

/**
 * The service answers after the first answer of Unleash, thus no request
 * passes a kill switch at the start. Without an answer in this time, all
 * features are on until the first answer.
 */
const UNLEASH_READY_TIMEOUT_MILLISECONDS = 10_000;

const MILLISECONDS_PER_SECOND = 1_000;

interface ApiServiceOptions {
  readonly environment: ApiEnvironment;
  readonly host: HostProcess;
  /** Started before this module loads (see `index.ts`) */
  readonly telemetry: Telemetry;
}

/** Composes the service, starts it, and stops it at `SIGTERM` and `SIGINT` */
export const runApiService = async ({
  environment,
  host,
  telemetry,
}: ApiServiceOptions) => {
  const { log } = host;
  const pendingWork = createPendingWork(log);
  const flags = createUnleashFlags({
    url: environment.UNLEASH_SERVER_API_URL,
    token: environment.UNLEASH_SERVER_API_TOKEN,
    appName: environment.UNLEASH_APP_NAME,
    refreshIntervalMilliseconds:
      environment.UNLEASH_REVALIDATE_SECONDS * MILLISECONDS_PER_SECOND,
    log,
  });
  if (!(await flags.waitUntilReady(UNLEASH_READY_TIMEOUT_MILLISECONDS)))
    log.warn(
      "Unleash did not answer in time: all features are on until its first answer",
    );

  const { context, isDatabaseAvailable, disconnectDatabase } =
    createApiApplicationContext({ environment, log, pendingWork, flags });

  const server = await createServer({
    context,
    serviceCredential: environment.API_SERVICE_CREDENTIAL,
    isHealthy: isDatabaseAvailable,
    pendingWork,
    isMcpServerTurnedOff: () =>
      flags.isEnabled(KillSwitchUnleashFlag.DisableMcpServer),
    releaseVersion: String(environment.RELEASE_NUMBER ?? "development"),
  });

  await server.listen({ port: environment.PORT, host: "0.0.0.0" });
  log.info("The API service listens", { port: environment.PORT });

  stopOnSignal(host, async () => {
    await server.close();
    await pendingWork.waitForAll();
    flags.close();
    await telemetry.shutdown();
    await disconnectDatabase();
  });
};
