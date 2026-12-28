import { diag, DiagConsoleLogger, DiagLogLevel } from "@opentelemetry/api";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { AwsInstrumentation } from "@opentelemetry/instrumentation-aws-sdk";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici";
import { NodeSDK } from "@opentelemetry/sdk-node";
import {
  BatchSpanProcessor,
  ParentBasedSampler,
} from "@opentelemetry/sdk-trace-node";
import { PrismaInstrumentation } from "@prisma/instrumentation";
import { FlushOnRootSpanEndProcessor } from "./modules/tracing/utils/FlushOnRootSpanEndProcessor";
import { RequestSampler } from "./modules/tracing/utils/RequestSampler";

// The SDK reports a rejected export and a full queue only through this
// channel. Without a logger, telemetry disappears without any evidence.
diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.WARN);

const sdk = new NodeSDK({
  serviceName: "sam",
  // The span pipeline is explicit because of the flush wrapper. The SDK makes
  // the log pipeline from the environment variables. Both send protobuf, and
  // all exporters read the endpoint from OTEL_EXPORTER_OTLP_ENDPOINT.
  spanProcessors: [
    new FlushOnRootSpanEndProcessor(
      // One request creates hundreds of spans, and a per-span export discards
      // whichever span ends while 30 sends are already in flight.
      new BatchSpanProcessor(
        new OTLPTraceExporter(),
        // Some spans of Next.js end after the root span, thus after the flush
        // of the request. The default of 5 seconds keeps them on hold long
        // enough for a freeze of the function to catch them.
        { scheduledDelayMillis: 1000 },
      ),
    ),
  ],
  // Without this option, the SDK makes an OTLP metrics pipeline from the
  // environment variables. That pipeline sends to `/v1/metrics` of the
  // configured endpoint, which the backend does not serve, thus each send
  // fails with a 404. The app records no metrics of its own, and an empty
  // list registers no meter provider.
  metricReaders: [],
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
  // decision of the root to all children, thus a ping creates no span at all,
  // and 9 of 10 polls of the Remote Control Program send no spans (`RequestSampler`).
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
