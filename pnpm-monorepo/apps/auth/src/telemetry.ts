import { FastifyOtelInstrumentation } from "@fastify/otel";
import { context, diag, DiagLogLevel } from "@opentelemetry/api";
import { suppressTracing } from "@opentelemetry/core";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace";
import { PrismaInstrumentation } from "@prisma/instrumentation";
import type { Logger } from "@sam-monorepo/application";
import { createDiagLogger } from "@sam-monorepo/infrastructure";
import type { AuthEnvironment } from "./env.js";
import { HEALTH_PATH } from "./healthRoute.js";

export interface Telemetry {
  /** Sends the waiting spans, and then stops the SDK */
  readonly shutdown: () => Promise<void>;
}

/**
 * For the health check: it has no caller, thus its database query would make
 * a trace of its own each time
 */
export const withoutTraces = <Result>(work: () => Result) =>
  context.with(suppressTracing(context.active()), work);

/**
 * Starts the OpenTelemetry SDK, only when `OTEL_EXPORTER_OTLP_ENDPOINT` is
 * set. The exporter sends `http/protobuf`, like the app, and reads the
 * endpoint and the headers from the `OTEL_EXPORTER_OTLP_*` variables. The
 * logs go to the standard output of the container, not to OpenTelemetry.
 */
export const startTelemetry = ({
  environment,
  log,
}: {
  readonly environment: AuthEnvironment;
  readonly log: Logger;
}): Telemetry => {
  if (!environment.OTEL_EXPORTER_OTLP_ENDPOINT)
    return { shutdown: async () => undefined };

  diag.setLogger(createDiagLogger(log), DiagLogLevel.WARN);

  const sdk = new NodeSDK({
    serviceName: environment.OTEL_SERVICE_NAME,
    spanProcessors: [
      new BatchSpanProcessor({ exporter: new OTLPTraceExporter() }),
    ],
    // An empty list stops the SDK from making a pipeline from the environment
    metricReaders: [],
    logRecordProcessors: [],
    instrumentations: [
      // A span for each request, as a child of the span of the caller
      new FastifyOtelInstrumentation({
        registerOnInitialization: true,
        ignorePaths: HEALTH_PATH,
        // The message of a database error can have the values of a query
        recordExceptions: false,
        // The use cases make their own spans (`withSpan`)
        instrumentHooks: false,
        instrumentHandler: false,
        requestHook: (span, request) => {
          span.updateName(
            `${request.method} ${request.routeOptions.url ?? ""}`,
          );
        },
      }),
      // The same as in the app
      new PrismaInstrumentation({
        ignoreSpanTypes: ["prisma:client:serialize"],
      }),
    ],
  });
  sdk.start();

  return { shutdown: () => sdk.shutdown() };
};
