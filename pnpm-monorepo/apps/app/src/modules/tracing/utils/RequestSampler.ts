import type { Attributes, Context, SpanKind } from "@opentelemetry/api";
import {
  SamplingDecision,
  TraceIdRatioBasedSampler,
  type Sampler,
  type SamplingResult,
} from "@opentelemetry/sdk-trace-node";
import { ATTR_URL_PATH } from "@opentelemetry/semantic-conventions";

/** Vercel requests this path to keep the function warm. */
const PING_PATH = "/_vercel/ping";

/** The endpoint of `src/app/api/trpc/[trpc]/route.ts` */
const TRPC_PATH_PREFIX = "/api/trpc/";

/**
 * The procedures that the consumers of the Remote Control Program call in
 * the background: the request of the lineup status (each minute for each
 * viewer, and every 5 seconds without the realtime delivery), the same
 * request of the open friend list and of an open dashboard of the Game MFD,
 * the list for the badge of the friend list (every 30 seconds for each
 * visible tab), and the renewal of the watch lease of the Log Analyzer. They
 * are the most frequent requests. Their errors go to the logs
 * (`toTrpcError()`), thus 1 of 10 traces is sufficient.
 */
const POLLING_PROCEDURES: ReadonlySet<string> = new Set([
  "friendList.listFriends",
  "friendList.watchCurrentStates",
  "gameMfd.watchCurrentStates",
  "lineupLiveStatus.watchCurrentStates",
  "logAnalyzer.renewWatchLease",
]);

const POLLING_TRACE_RATIO = 0.1;

/** Only parses the relative target of a request. The host has no effect. */
const PARSE_BASE_URL = "http://localhost";

/** Null for a target that is not a valid URL path */
const getPathname = (target: string) => {
  try {
    return new URL(target, PARSE_BASE_URL).pathname;
  } catch {
    return null;
  }
};

/**
 * True for a request of the tRPC client with only the polling procedures.
 * The client (`httpBatchStreamLink` in `src/trpc/react.tsx`) puts the names
 * of the batched procedures into the path, separated by commas, for example
 * `/api/trpc/lineupLiveStatus.watchCurrentStates,logAnalyzer.renewWatchLease`.
 * A query is a GET with the input in the query string, a mutation is a POST.
 * The client batches the queries and the mutations separately.
 */
const isPollingRequest = (pathname: string) => {
  if (!pathname.startsWith(TRPC_PATH_PREFIX)) return false;

  let procedures: string;
  try {
    procedures = decodeURIComponent(pathname.slice(TRPC_PATH_PREFIX.length));
  } catch {
    return false;
  }
  return procedures
    .split(",")
    .every((procedure) => POLLING_PROCEDURES.has(procedure));
};

/**
 * The decision for the root span of a request: no ping, 1 of 10 requests
 * with only the polling procedures of the consumers (by the trace id),
 * and all other requests. Only the root span of a request carries the path.
 */
export class RequestSampler implements Sampler {
  readonly #pollingSampler = new TraceIdRatioBasedSampler(POLLING_TRACE_RATIO);

  shouldSample(
    context: Context,
    traceId: string,
    spanName: string,
    spanKind: SpanKind,
    attributes: Attributes,
  ): SamplingResult {
    // The HTTP instrumentation uses the stable attribute; the tracer of
    // Next.js, which makes its own root spans, still uses the legacy one with
    // the query string.
    const target = attributes[ATTR_URL_PATH] ?? attributes["http.target"];
    const pathname = typeof target === "string" ? getPathname(target) : null;

    if (pathname === PING_PATH)
      return { decision: SamplingDecision.NOT_RECORD };
    if (pathname !== null && isPollingRequest(pathname))
      return this.#pollingSampler.shouldSample(context, traceId);
    return { decision: SamplingDecision.RECORD_AND_SAMPLED };
  }

  toString(): string {
    return `RequestSampler{${this.#pollingSampler.toString()}}`;
  }
}
