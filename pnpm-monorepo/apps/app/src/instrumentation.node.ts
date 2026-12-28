import { diag, DiagConsoleLogger, DiagLogLevel } from "@opentelemetry/api";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { AwsInstrumentation } from "@opentelemetry/instrumentation-aws-sdk";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { ParentBasedSampler } from "@opentelemetry/sdk-trace-node";
import { PrismaInstrumentation } from "@prisma/instrumentation";
import { RequestSampler } from "./modules/tracing/utils/RequestSampler";

// The SDK reports a rejected export and a full queue only through this
// channel. Without a logger, telemetry disappears without any evidence.
diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.WARN);

const sdk = new NodeSDK({
  serviceName: "sam",
  traceExporter: new OTLPTraceExporter(),
  // Without this option, the SDK makes an OTLP metrics pipeline from the
  // environment variables. That pipeline sends to `/v1/metrics` of the
  // configured endpoint, which the backend does not serve, thus each send
  // fails with a 404. The app records no metrics of its own, and an empty
  // list registers no meter provider.
  metricReaders: [],
  // Without this option, the SDK also makes an OTLP log pipeline from the
  // environment variables. The app writes its log records only to the output
  // of the process (`modules/logging`). With an empty list, the logger
  // provider sends nothing.
  logRecordProcessors: [],
  // Only the libraries that the app uses. The auto-instrumentations package
  // loads and hooks about 40 modules in each cold start. The driver of Prisma
  // (`pg`) stays without an instrumentation: Prisma instruments the same
  // queries and its spans carry the SQL, thus the spans of the driver only
  // double the volume of each trace.
  instrumentations: [
    // Next.js makes the root span of each request. A span of this
    // instrumentation for the incoming request becomes the parent of that root
    // span, and Next.js writes to the parent after its end. The SDK then logs a
    // warning for each request.
    new HttpInstrumentation({ disableIncomingRequestInstrumentation: true }),
    new UndiciInstrumentation(),
    new AwsInstrumentation(),
    // The serialization of each result is approximately a fifth of the spans of the app, and it is not slow
    new PrismaInstrumentation({ ignoreSpanTypes: ["prisma:client:serialize"] }),
  ],
  // Only the root span of a request carries the path. The wrapper hands the
  // decision of the root to all children, thus a health check creates no span
  // at all, and 9 of 10 polls of the Remote Control Program send no spans
  // (`RequestSampler`).
  // A caller which sends a sampled traceparent must not lift the filter,
  // therefore the same sampler also decides for a remote parent.
  sampler: new ParentBasedSampler({
    root: new RequestSampler(),
    remoteParentSampled: new RequestSampler(),
  }),
});

sdk.start();

/**
 * Only sends the waiting telemetry. Next.js also handles the signal: it
 * completes the running requests with their `after()` work and then ends the
 * process, thus an exit here would stop this work. The telemetry of this last
 * work is lost.
 */
process.on("SIGTERM", () => {
  void sdk.shutdown().catch((error: unknown) => {
    diag.warn(`The shutdown of the telemetry failed: ${String(error)}`);
  });
});
