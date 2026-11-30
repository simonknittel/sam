import type { SpanContext } from "@opentelemetry/api";
import type { ReadableSpan } from "@opentelemetry/sdk-trace-node";
import { describe, expect, it, vi } from "vitest";
import { FlushOnRootSpanEndProcessor } from "./FlushOnRootSpanEndProcessor";

const createWrappedProcessor = () => ({
  onStart: vi.fn(),
  onEnding: vi.fn(),
  onEnd: vi.fn(),
  forceFlush: vi.fn(() => Promise.resolve()),
  shutdown: vi.fn(() => Promise.resolve()),
});

const createSpan = (parentSpanContext?: Partial<SpanContext>) =>
  ({ parentSpanContext }) as ReadableSpan;

describe("FlushOnRootSpanEndProcessor", () => {
  it("flushes when a span without a parent ends", () => {
    const wrappedProcessor = createWrappedProcessor();
    const processor = new FlushOnRootSpanEndProcessor(wrappedProcessor);

    processor.onEnd(createSpan());

    expect(wrappedProcessor.forceFlush).toHaveBeenCalledOnce();
  });

  it("flushes when a span with a remote parent ends", () => {
    const wrappedProcessor = createWrappedProcessor();
    const processor = new FlushOnRootSpanEndProcessor(wrappedProcessor);

    processor.onEnd(createSpan({ isRemote: true }));

    expect(wrappedProcessor.forceFlush).toHaveBeenCalledOnce();
  });

  it("does not flush when a span with a local parent ends", () => {
    const wrappedProcessor = createWrappedProcessor();
    const processor = new FlushOnRootSpanEndProcessor(wrappedProcessor);

    processor.onEnd(createSpan({ isRemote: false }));

    expect(wrappedProcessor.forceFlush).not.toHaveBeenCalled();
  });

  it("swallows a failed flush", async () => {
    const wrappedProcessor = createWrappedProcessor();
    wrappedProcessor.forceFlush.mockRejectedValue(new Error("export failed"));
    const processor = new FlushOnRootSpanEndProcessor(wrappedProcessor);

    expect(() => processor.onEnd(createSpan())).not.toThrow();
    await vi.waitFor(() =>
      expect(wrappedProcessor.forceFlush).toHaveBeenCalledOnce(),
    );
  });

  it("swallows a flush which throws immediately", () => {
    const wrappedProcessor = createWrappedProcessor();
    wrappedProcessor.forceFlush.mockImplementation(() => {
      throw new Error("no exporter");
    });
    const processor = new FlushOnRootSpanEndProcessor(wrappedProcessor);

    expect(() => processor.onEnd(createSpan())).not.toThrow();
  });
});
