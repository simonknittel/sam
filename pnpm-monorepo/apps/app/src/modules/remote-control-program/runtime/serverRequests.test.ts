import { ConnectionTokenRefusedError } from "@sam-monorepo/remote-control-program-runtime";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { requestConnectionToken } from "./serverRequests";

const requestWithAnswer = (response: Response) => {
  vi.stubGlobal("fetch", () => Promise.resolve(response));

  return requestConnectionToken(
    "runtime-1",
    "citizen-1",
    new AbortController().signal,
  );
};

describe("requestConnectionToken()", () => {
  beforeEach(() => {
    vi.stubGlobal("window", { location: { origin: "https://sam.example" } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test.each([{ error: "Forbidden" }, { message: "Forbidden" }])(
    "ends the connection after the 403 of SAM %j",
    async (body) => {
      await expect(
        requestWithAnswer(Response.json(body, { status: 403 })),
      ).rejects.toBeInstanceOf(ConnectionTokenRefusedError);
    },
  );

  test.each(["", "<html></html>"])(
    "gives a temporary error after the 403 of a proxy with the body '%s'",
    async (body) => {
      const request = requestWithAnswer(new Response(body, { status: 403 }));

      await expect(request).rejects.toThrow(
        "The token route answered with 403",
      );
      await expect(request).rejects.not.toBeInstanceOf(
        ConnectionTokenRefusedError,
      );
    },
  );
});
