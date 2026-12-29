import { createJsonLogger } from "@sam-monorepo/infrastructure";
import * as z from "zod";
import { parseApiEnvironment, type ApiEnvironment } from "./env.js";
import { startTelemetry } from "./telemetry.js";

const log = createJsonLogger();

// The logs get each error as a JSON line without personal data (`describeError()`)
process.on("uncaughtException", (error) => {
  log.error("An uncaught error stopped the API service", { error });
  process.exit(1);
});
process.on("unhandledRejection", (reason) => {
  log.error("An unhandled rejection stopped the API service", {
    error: reason,
  });
  process.exit(1);
});

let environment: ApiEnvironment;
try {
  environment = parseApiEnvironment(process.env);
} catch (error) {
  // The issues name the variables, not their values
  log.error("The environment of the API service is not valid", {
    issues:
      error instanceof z.ZodError
        ? error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          }))
        : [],
  });
  process.exit(1);
}

const telemetry = startTelemetry({ environment, log });

// The other modules load after the start of the SDK, thus the Prisma client finds its instrumentation
const { runApiService } = await import("./main.js");
await runApiService({ environment, log, telemetry });
