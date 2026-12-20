import type { Context } from "@opentelemetry/api";
import {
  ParentBasedSampler,
  SamplingDecision,
  TraceIdRatioBasedSampler,
  type Sampler,
  type SamplingResult,
} from "@opentelemetry/sdk-trace";

/** The root span of one upload of frames of a runtime */
export const STATE_UPLOAD_SPAN_NAME = "handleRuntimeGrpcFrames";

/**
 * The uploads of the history lane are the most frequent traces: each owner
 * sends one at least each `GRPC_CONNECTOR.historyBlockMilliseconds`. The logs
 * and the metrics count all of them and their errors, thus 1 of 10 traces is
 * sufficient. The live lane and the delivery of the states record no spans:
 * they run some times each second.
 */
const FREQUENT_TRACE_RATIO = 0.1;

const FREQUENT_ROOT_SPAN_NAMES: ReadonlySet<string> = new Set([
  STATE_UPLOAD_SPAN_NAME,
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
