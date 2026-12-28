import { env } from "@/env";
import { isSpanContextValid, trace } from "@opentelemetry/api";
import { serializeError } from "serialize-error";
import { logToConsole } from "./console";
import { LogLevel } from "./types";

/**
 * `JSON.stringify()` gives `{}` for an `Error`. Thus each argument that is an
 * `Error` becomes a plain object.
 */
const serializeErrors = (args: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(args).map(([key, value]) => [
      key,
      value instanceof Error ? serializeError(value) : value,
    ]),
  );

const getTraceContext = () => {
  const spanContext = trace.getActiveSpan()?.spanContext();
  if (!spanContext || !isSpanContextValid(spanContext)) return {};

  return { trace_id: spanContext.traceId, span_id: spanContext.spanId };
};

const createLogLevel =
  (level: LogLevel) =>
  (message: string, args: Record<string, unknown> = {}) => {
    logToConsole({
      ...serializeErrors(args),
      timestamp: new Date().toISOString(),
      level,
      message,
      host: new URL(env.APP_BASE_URL).host,
      stack: new Error().stack,
      ...(env.COMMIT_SHA && { commitSha: env.COMMIT_SHA }),
      ...getTraceContext(),
    });
  };

export const log = {
  info: createLogLevel(LogLevel.Info),
  warn: createLogLevel(LogLevel.Warn),
  error: createLogLevel(LogLevel.Error),
};
