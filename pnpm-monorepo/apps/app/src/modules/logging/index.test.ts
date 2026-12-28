import { trace, TraceFlags } from "@opentelemetry/api";
import {
  afterEach,
  describe,
  expect,
  test,
  vi,
  type MockInstance,
} from "vitest";
import { log } from ".";

vi.mock("@/env", () => ({
  env: {
    NODE_ENV: "production",
    APP_BASE_URL: "https://sam.example.com",
  },
}));

const getConsoleEntry = (consoleMethod: MockInstance<typeof console.error>) =>
  JSON.parse(consoleMethod.mock.calls[0][0] as string) as Record<
    string,
    unknown
  >;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("log", () => {
  test("writes an error as one JSON line", () => {
    const consoleError = vi.spyOn(console, "error").mockReturnValue();

    log.error("Failed to fetch roles", {
      error: new TypeError("Database not reachable"),
      reason: "Timeout",
    });

    const entry = getConsoleEntry(consoleError);
    expect(entry).toMatchObject({
      message: "Failed to fetch roles",
      level: "error",
      host: "sam.example.com",
      error: { name: "TypeError", message: "Database not reachable" },
      reason: "Timeout",
    });
    expect(entry.error).toHaveProperty(
      "stack",
      expect.stringContaining("TypeError: Database not reachable"),
    );
    expect(entry).not.toHaveProperty("trace_id");
  });

  test("adds the ids of the active span", () => {
    const consoleInfo = vi.spyOn(console, "info").mockReturnValue();
    const spanContext = {
      traceId: "0af7651916cd43dd8448eb211c80319c",
      spanId: "b7ad6b7169203331",
      traceFlags: TraceFlags.SAMPLED,
    };
    vi.spyOn(trace, "getActiveSpan").mockReturnValue(
      trace.wrapSpanContext(spanContext),
    );

    log.info("Login attempt");

    expect(getConsoleEntry(consoleInfo)).toMatchObject({
      trace_id: spanContext.traceId,
      span_id: spanContext.spanId,
    });
  });
});
