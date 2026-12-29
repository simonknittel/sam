import { FastifyOtelInstrumentation } from "@fastify/otel";
import { diag, DiagLogLevel } from "@opentelemetry/api";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace";
import { PrismaInstrumentation } from "@prisma/instrumentation";
import type { Logger } from "@sam-monorepo/application";
import { createDiagLogger } from "@sam-monorepo/infrastructure";
import type { FastifyPluginCallback } from "fastify";
import type { ApiEnvironment } from "./env.js";
import { HEALTH_PATH } from "./healthRoute.js";

export interface Telemetry {
  /**
   * Makes a span for each request, as a child of the span of the caller. Null
   * without an endpoint for the traces.
   */
  readonly requestPlugin: FastifyPluginCallback | null;
  /** Sends the waiting spans, and then stops the SDK */
  readonly shutdown: () => Promise<void>;
}

/**
 * Starts the OpenTelemetry SDK, only when `OTEL_EXPORTER_OTLP_ENDPOINT` is
 * set. The exporter sends `http/protobuf`, like the app, and reads the
 * endpoint and the headers from the `OTEL_EXPORTER_OTLP_*` variables. The
 * logs go to the standard output of the container, not to OpenTelemetry. The
 * app decides which traces are recorded: the default sampler obeys the caller.
 */
export const startTelemetry = ({
  environment,
  log,
}: {
  readonly environment: ApiEnvironment;
  readonly log: Logger;
}): Telemetry => {
  if (!environment.OTEL_EXPORTER_OTLP_ENDPOINT)
    return { requestPlugin: null, shutdown: async () => undefined };

  diag.setLogger(createDiagLogger(log), DiagLogLevel.WARN);

  const fastifyInstrumentation = new FastifyOtelInstrumentation({
    ignorePaths: HEALTH_PATH,
    // The use cases make their own spans (`withSpan`)
    instrumentHooks: false,
    instrumentHandler: false,
    requestHook: (span, request) => {
      span.updateName(`${request.method} ${request.routeOptions.url ?? ""}`);
    },
  });
  const sdk = new NodeSDK({
    serviceName: environment.OTEL_SERVICE_NAME,
    spanProcessors: [
      new BatchSpanProcessor({ exporter: new OTLPTraceExporter() }),
    ],
    // An empty list stops the SDK from making a pipeline from the environment
    metricReaders: [],
    logRecordProcessors: [],
    instrumentations: [
      fastifyInstrumentation,
      // The same as in the app
      new PrismaInstrumentation({
        ignoreSpanTypes: ["prisma:client:serialize"],
      }),
    ],
  });
  sdk.start();

  return {
    requestPlugin: fastifyInstrumentation.plugin(),
    shutdown: () => sdk.shutdown(),
  };
};
