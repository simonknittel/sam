import {
  createJsonLogger,
  exitOnUnhandledErrors,
  readEnvironmentOrExit,
  type HostProcess,
} from "@sam-monorepo/infrastructure";
import { parseAuthEnvironment } from "./env.js";
import { startTelemetry } from "./telemetry.js";

const log = createJsonLogger();
const host: HostProcess = { name: "login service", log };

exitOnUnhandledErrors(host);
const environment = readEnvironmentOrExit(host, parseAuthEnvironment);
const telemetry = startTelemetry({ environment, log });

// The other modules load after the start of the SDK, thus the instrumentations find Fastify and the Prisma client
const { runAuthService } = await import("./main.js");
await runAuthService({ environment, host, telemetry });
