import {
  ROOT_CONTEXT,
  SpanKind,
  trace,
  TraceFlags,
  type Context,
} from "@opentelemetry/api";
import { SamplingDecision } from "@opentelemetry/sdk-trace";
import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import {
  createRelaySampler,
  STATE_PUBLICATION_SPAN_NAME,
  STATE_UPLOAD_SPAN_NAME,
} from "./traceSampler.js";

/** Evenly distributed trace ids, the same in each run */
const TRACE_IDS = Array.from({ length: 2_000 }, (_value, index) =>
  createHash("sha256").update(String(index)).digest("hex").slice(0, 32),
);

const countSampledTraces = (
  spanName: string,
  context: Context = ROOT_CONTEXT,
) => {
  const sampler = createRelaySampler();
  return TRACE_IDS.filter(
    (traceId) =>
      sampler.shouldSample(
        context,
        traceId,
        spanName,
        SpanKind.INTERNAL,
        {},
        [],
      ).decision === SamplingDecision.RECORD_AND_SAMPLED,
  ).length;
};

test("records 1 of 10 traces of the state uploads and the state publications, and all other traces", () => {
  for (const spanName of [
    STATE_UPLOAD_SPAN_NAME,
    STATE_PUBLICATION_SPAN_NAME,
  ]) {
    const sampledCount = countSampledTraces(spanName);
    expect(sampledCount).toBeGreaterThan(TRACE_IDS.length * 0.07);
    expect(sampledCount).toBeLessThan(TRACE_IDS.length * 0.13);
  }

  expect(countSampledTraces("handleRuntimeFeedEntries")).toBe(TRACE_IDS.length);
});

test("gives a child span the decision of its parent", () => {
  const parentOf = (traceFlags: TraceFlags) =>
    trace.setSpanContext(ROOT_CONTEXT, {
      traceId: TRACE_IDS[0]!,
      spanId: "0123456789abcdef",
      traceFlags,
    });

  expect(
    countSampledTraces("publishStateValues", parentOf(TraceFlags.NONE)),
  ).toBe(0);
  expect(
    countSampledTraces(STATE_UPLOAD_SPAN_NAME, parentOf(TraceFlags.SAMPLED)),
  ).toBe(TRACE_IDS.length);
});
