import type { Logger } from "@sam-monorepo/application";
import { createApiApplicationContext } from "./applicationContext.js";
import { createBackgroundWork } from "./backgroundWork.js";
import { createServer } from "./createServer.js";
import type { ApiEnvironment } from "./env.js";
import type { Telemetry } from "./telemetry.js";

/**
 * Below the 10 seconds of `docker stop` before it kills the process. Thus the
 * process exits itself, also when a step of the controlled stop does not end.
 */
const SHUTDOWN_TIMEOUT_MILLISECONDS = 9_000;

interface ApiServiceOptions {
  readonly environment: ApiEnvironment;
  readonly log: Logger;
  /** Started before this module loads (see `index.ts`) */
  readonly telemetry: Telemetry;
}

/** Composes the service, starts it, and stops it at `SIGTERM` and `SIGINT` */
export const runApiService = async ({
  environment,
  log,
  telemetry,
}: ApiServiceOptions) => {
  const backgroundWork = createBackgroundWork(log);
  const { context, isDatabaseAvailable, disconnectDatabase } =
    createApiApplicationContext({ environment, log, backgroundWork });

  const server = await createServer({
    context,
    serviceCredential: environment.API_SERVICE_CREDENTIAL,
    isHealthy: isDatabaseAvailable,
    telemetryPlugin: telemetry.requestPlugin,
  });

  await server.listen({ port: environment.PORT, host: "0.0.0.0" });
  log.info("The API service listens", { port: environment.PORT });

  let isStopping = false;
  const stop = async (signal: NodeJS.Signals) => {
    if (isStopping) return;
    isStopping = true;
    log.info("The API service stops", { signal });
    setTimeout(() => {
      log.error("The controlled stop of the API service took too long");
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MILLISECONDS).unref();

    try {
      // Completes the running requests
      await server.close();
      await backgroundWork.waitForAll();
      await telemetry.shutdown();
      await disconnectDatabase();
      log.info("The API service stopped");
      process.exit(0);
    } catch (error) {
      log.error("The controlled stop of the API service failed", { error });
      process.exit(1);
    }
  };

  process.once("SIGTERM", (signal) => void stop(signal));
  process.once("SIGINT", (signal) => void stop(signal));
};
