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

/**
 * `RUNTIME_CONNECTION_TOKEN_PATH` of the `domain` package. This module loads
 * before the start of the instrumentation, and an import of `domain` would
 * also load the database package.
 */
const CONNECTION_TOKEN_PATH = "/api/remote-control-program/connection-token";

/** The endpoint of `src/app/api/trpc/[trpc]/route.ts` */
const TRPC_PATH_PREFIX = "/api/trpc/";

/**
 * The procedures that the pages of the Remote Control Program call again and
 * again in the background, every 2 to 60 seconds for each visible tab. With
 * the connection tokens, they are the most frequent requests. Their errors go
 * to the logs (`toTrpcError()`), thus 1 of 10 traces is sufficient.
 *
 * Add each new procedure with a `refetchInterval` or a timer. Do not add a
 * procedure that only an action of the user calls.
 */
const POLLING_PROCEDURES: ReadonlySet<string> = new Set([
  "friendList.listFriends",
  "friendList.watchCurrentStates",
  "gameMfd.listGroupCandidates",
  "gameMfd.watchCurrentStates",
  "gameMfd.watchGroupStates",
  "gameTelemetryInspector.readFieldHistory",
  "gameTelemetryInspector.watchCurrentStates",
  "lineupLiveStatus.watchCurrentStates",
  "logAnalyzer.listSharingOwners",
  "logAnalyzer.renewWatchLease",
  "remoteControlProgram.getSharingPopover",
  "remoteControlProgram.listOwnRuntimes",
  "remoteControlProgram.readOwnLatestRawFrame",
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
 * True for the request of a connection token, which each connected runtime
 * sends each minute, and for a request of the tRPC client with only the
 * polling procedures. The client (`httpBatchStreamLink` in
 * `src/trpc/react.tsx`) puts the names of the batched procedures into the
 * path, separated by commas, for example
 * `/api/trpc/lineupLiveStatus.watchCurrentStates,logAnalyzer.renewWatchLease`.
 * A query is a GET with the input in the query string, a mutation is a POST.
 * The client batches the queries and the mutations separately.
 */
const isPollingRequest = (pathname: string) => {
  if (pathname === CONNECTION_TOKEN_PATH) return true;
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
 * The decision for the root span of a request: no ping, 1 of 10 polling
 * requests of the Remote Control Program (by the trace id), and all other
 * requests. Only the root span of a request carries the path.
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
