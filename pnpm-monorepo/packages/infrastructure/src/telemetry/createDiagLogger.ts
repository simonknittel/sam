import type { DiagLogger } from "@opentelemetry/api";
import type { Logger } from "@sam-monorepo/application";

/**
 * Writes the reports of the SDK (for example a refused export) as JSON
 * lines. Without a logger, telemetry disappears without any evidence.
 */
export const createDiagLogger = (log: Logger): DiagLogger => {
  const ignore = () => undefined;

  return {
    error: (message, ...args) =>
      log.error(`OpenTelemetry: ${message}`, { details: args.map(String) }),
    warn: (message, ...args) =>
      log.warn(`OpenTelemetry: ${message}`, { details: args.map(String) }),
    info: ignore,
    debug: ignore,
    verbose: ignore,
  };
};
