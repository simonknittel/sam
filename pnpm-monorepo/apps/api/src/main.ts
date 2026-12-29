import { stopOnSignal, type HostProcess } from "@sam-monorepo/infrastructure";
import { createApiApplicationContext } from "./applicationContext.js";
import { createServer } from "./createServer.js";
import type { ApiEnvironment } from "./env.js";
import { createPendingWork } from "./pendingWork.js";
import type { Telemetry } from "./telemetry.js";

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
  const { context, isDatabaseAvailable, disconnectDatabase } =
    createApiApplicationContext({ environment, log, pendingWork });

  const server = await createServer({
    context,
    serviceCredential: environment.API_SERVICE_CREDENTIAL,
    isHealthy: isDatabaseAvailable,
    pendingWork,
  });

  await server.listen({ port: environment.PORT, host: "0.0.0.0" });
  log.info("The API service listens", { port: environment.PORT });

  stopOnSignal(host, async () => {
    await server.close();
    await pendingWork.waitForAll();
    await telemetry.shutdown();
    await disconnectDatabase();
  });
};
