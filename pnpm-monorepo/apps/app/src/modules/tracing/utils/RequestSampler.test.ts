import { ROOT_CONTEXT, SpanKind, type Attributes } from "@opentelemetry/api";
import { SamplingDecision } from "@opentelemetry/sdk-trace-node";
import { ATTR_URL_PATH } from "@opentelemetry/semantic-conventions";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { RequestSampler } from "./RequestSampler";

/** Evenly distributed trace ids, the same in each run */
const TRACE_IDS = Array.from({ length: 2_000 }, (_value, index) =>
  createHash("sha256").update(String(index)).digest("hex").slice(0, 32),
);

const POLLING_PATH =
  "/api/trpc/remoteControlProgram.renewWatchLease,remoteControlProgram.renewWatchLease";

const countSampledRequests = (attributes: Attributes) => {
  const sampler = new RequestSampler();
  return TRACE_IDS.filter(
    (traceId) =>
      sampler.shouldSample(
        ROOT_CONTEXT,
        traceId,
        "GET /api/trpc/[trpc]",
        SpanKind.SERVER,
        attributes,
      ).decision === SamplingDecision.RECORD_AND_SAMPLED,
  ).length;
};

describe("RequestSampler", () => {
  it("records 1 of 10 requests with only the polling procedures of the lineup status", () => {
    for (const attributes of [
      { [ATTR_URL_PATH]: POLLING_PATH },
      // The tracer of Next.js gives the target with the query string of a batched query
      {
        "http.target":
          "/api/trpc/remoteControlProgram.readCurrentStatesSnapshot?batch=1&input=%7B%7D",
      },
      { [ATTR_URL_PATH]: POLLING_PATH.replaceAll(",", "%2C") },
    ]) {
      const sampledCount = countSampledRequests(attributes);
      expect(sampledCount).toBeGreaterThan(TRACE_IDS.length * 0.07);
      expect(sampledCount).toBeLessThan(TRACE_IDS.length * 0.13);
    }
  });

  it("records each other request, and no ping", () => {
    for (const attributes of [
      // A batch with a different procedure
      {
        [ATTR_URL_PATH]:
          "/api/trpc/remoteControlProgram.readCurrentStatesSnapshot,remoteControlProgram.listOwnRuntimes",
      },
      { [ATTR_URL_PATH]: "/api/trpc/remoteControlProgram.readFeedEntries" },
      { "http.target": "/events/123" },
      {},
    ])
      expect(countSampledRequests(attributes)).toBe(TRACE_IDS.length);

    expect(countSampledRequests({ [ATTR_URL_PATH]: "/_vercel/ping" })).toBe(0);
  });
});
