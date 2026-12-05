import { ROOT_CONTEXT, SpanKind } from "@opentelemetry/api";
import { SamplingDecision } from "@opentelemetry/sdk-trace";
import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import {
  createRelaySampler,
  STATE_PUBLICATION_SPAN_NAME,
  STATE_UPLOAD_SPAN_NAME,
  WAITING_STATE_VALUES_SPAN_NAME,
} from "./traceSampler.js";

/** Evenly distributed trace ids, the same in each run */
const TRACE_IDS = Array.from({ length: 2_000 }, (_value, index) =>
  createHash("sha256").update(String(index)).digest("hex").slice(0, 32),
);

const countSampledTraces = (spanName: string) => {
  const sampler = createRelaySampler();
  return TRACE_IDS.filter(
    (traceId) =>
      sampler.shouldSample(
        ROOT_CONTEXT,
        traceId,
        spanName,
        SpanKind.INTERNAL,
        {},
        [],
      ).decision === SamplingDecision.RECORD_AND_SAMPLED,
  ).length;
};

test("records 1 of 10 traces of the state uploads, the waiting values and the state publications, and all other traces", () => {
  for (const spanName of [
    STATE_UPLOAD_SPAN_NAME,
    WAITING_STATE_VALUES_SPAN_NAME,
    STATE_PUBLICATION_SPAN_NAME,
  ]) {
    const sampledCount = countSampledTraces(spanName);
    expect(sampledCount).toBeGreaterThan(TRACE_IDS.length * 0.07);
    expect(sampledCount).toBeLessThan(TRACE_IDS.length * 0.13);
  }

  expect(countSampledTraces("handleRuntimeFeedEntries")).toBe(TRACE_IDS.length);
});
