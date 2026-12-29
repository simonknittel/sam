import { FastifyOtelInstrumentation } from "@fastify/otel";
import {
  diag,
  DiagLogLevel,
  type Attributes,
  type Context,
  type SpanKind,
} from "@opentelemetry/api";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { NodeSDK } from "@opentelemetry/sdk-node";
import {
  BatchSpanProcessor,
  ParentBasedSampler,
  SamplingDecision,
  type Sampler,
  type SamplingResult,
} from "@opentelemetry/sdk-trace";
import { PrismaInstrumentation } from "@prisma/instrumentation";
import type { Logger } from "@sam-monorepo/application";
import { createDiagLogger } from "../telemetry/createDiagLogger.js";
import { HEALTH_PATH } from "./healthRoute.js";

export interface Telemetry {
  /** Sends the waiting spans, and then stops the SDK */
  readonly shutdown: () => Promise<void>;
}

/** The instrumentation sets it only for a request of an existing route */
const ROUTE_ATTRIBUTE = "http.route";

/**
 * The decision for a span without a caller that traces: each request of a
 * public path, for example of an MCP client. Not the database query of the
 * health check, which would make a trace of its own each time.
 */
class RequestRootSampler implements Sampler {
  shouldSample(
    _context: Context,
    _traceId: string,
    _spanName: string,
    _spanKind: SpanKind,
    attributes: Attributes,
  ): SamplingResult {
    return {
      decision:
        ROUTE_ATTRIBUTE in attributes
          ? SamplingDecision.RECORD_AND_SAMPLED
          : SamplingDecision.NOT_RECORD,
    };
  }

  toString() {
    return "RequestRootSampler";
  }
}

/**
 * For a service with Fastify. Starts the OpenTelemetry SDK, only when `OTEL_EXPORTER_OTLP_ENDPOINT` is
 * set. The exporter sends `http/protobuf`, like the app, and reads the
 * endpoint and the headers from the `OTEL_EXPORTER_OTLP_*` variables. The
 * logs go to the standard output of the container, not to OpenTelemetry. A
 * caller with a trace, for example the app, decides if it is recorded.
 */
export const startTelemetry = ({
  environment,
  log,
}: {
  readonly environment: {
    readonly OTEL_EXPORTER_OTLP_ENDPOINT?: string | undefined;
    readonly OTEL_SERVICE_NAME: string;
  };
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
    sampler: new ParentBasedSampler({ root: new RequestRootSampler() }),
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
          // The query can have a secret, for example the code of a login
          span.setAttribute("url.path", request.url.split("?")[0] ?? "");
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
