import {
  createJsonLogger,
  exitOnUnhandledErrors,
  readEnvironmentOrExit,
  type HostProcess,
} from "@sam-monorepo/infrastructure";
import { parseRelayEnvironment } from "./env.js";
import { startTelemetry } from "./telemetry.js";

/**
 * The relay service of the Remote Control Program (see
 * `docs/architecture/remote-control-program/README.md#relay`)
 */

const log = createJsonLogger();
const host: HostProcess = { name: "relay service", log };

exitOnUnhandledErrors(host);
const environment = readEnvironmentOrExit(host, parseRelayEnvironment);
const telemetry = startTelemetry({ environment, log });

// The other modules load after the start of the SDK: a meter that a module makes before the start records nothing
const { runRelayService } = await import("./main.js");
await runRelayService({ environment, host, telemetry });
