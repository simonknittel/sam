import {
  createJsonLogger,
  exitOnUnhandledErrors,
  readEnvironmentOrExit,
  type HostProcess,
} from "@sam-monorepo/infrastructure";
import { startTelemetry } from "@sam-monorepo/infrastructure/service";
import { parseAuthEnvironment } from "./env.js";

const log = createJsonLogger();
const host: HostProcess = { name: "authentication service", log };

exitOnUnhandledErrors(host);
const environment = readEnvironmentOrExit(host, parseAuthEnvironment);
const telemetry = startTelemetry({ environment, log });

// The other modules load after the start of the SDK, thus the instrumentations find Fastify and the Prisma client
const { runAuthService } = await import("./main.js");
await runAuthService({ environment, host, telemetry });
