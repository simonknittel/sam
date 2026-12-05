import type { Context } from "@opentelemetry/api";
import {
  ParentBasedSampler,
  SamplingDecision,
  TraceIdRatioBasedSampler,
  type Sampler,
  type SamplingResult,
} from "@opentelemetry/sdk-trace";

/** The root span of one `grpc_frames` message of a runtime */
export const STATE_UPLOAD_SPAN_NAME = "handleRuntimeGrpcFrames";

/** The root span of the waiting values of a runtime at the end of their interval */
export const WAITING_STATE_VALUES_SPAN_NAME =
  "publishRuntimeWaitingStateValues";

/** The root span of one publication of the states to one viewer */
export const STATE_PUBLICATION_SPAN_NAME = "flushStateDelivery";

/**
 * The state uploads, the waiting values and the state publications are the
 * most frequent traces: each owner sends approximately one upload each
 * second, a changed value can wait each 2 seconds, and each watching viewer
 * gets one publication each 2 seconds. The logs and the metrics count all of
 * them and their errors, thus 1 of 10 traces is sufficient.
 */
const FREQUENT_TRACE_RATIO = 0.1;

const FREQUENT_ROOT_SPAN_NAMES: ReadonlySet<string> = new Set([
  STATE_UPLOAD_SPAN_NAME,
  WAITING_STATE_VALUES_SPAN_NAME,
  STATE_PUBLICATION_SPAN_NAME,
]);

/**
 * The decision for a root span: the frequent traces by the trace id, all
 * other traces always
 */
class RelayRootSampler implements Sampler {
  readonly #frequentTraceSampler = new TraceIdRatioBasedSampler(
    FREQUENT_TRACE_RATIO,
  );

  shouldSample(
    context: Context,
    traceId: string,
    spanName: string,
  ): SamplingResult {
    if (FREQUENT_ROOT_SPAN_NAMES.has(spanName))
      return this.#frequentTraceSampler.shouldSample(context, traceId);

    return { decision: SamplingDecision.RECORD_AND_SAMPLED };
  }

  toString() {
    return `RelayRootSampler{${this.#frequentTraceSampler.toString()}}`;
  }
}

/** The children of a span follow the decision of their root span */
export const createRelaySampler = (): Sampler =>
  new ParentBasedSampler({ root: new RelayRootSampler() });
