import {
  createJsonLogger,
  exitOnUnhandledErrors,
  readEnvironmentOrExit,
  type HostProcess,
} from "@sam-monorepo/infrastructure";
import { startTelemetry } from "@sam-monorepo/infrastructure/service";
import { parseApiEnvironment } from "./env.js";

const log = createJsonLogger();
const host: HostProcess = { name: "API service", log };

exitOnUnhandledErrors(host);
const environment = readEnvironmentOrExit(host, parseApiEnvironment);
const telemetry = startTelemetry({ environment, log });

// The other modules load after the start of the SDK, thus the instrumentations find Fastify and the Prisma client
const { runApiService } = await import("./main.js");
await runApiService({ environment, host, telemetry });
