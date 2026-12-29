import {
  createServer,
  request as httpRequest,
  type RequestListener,
  type Server,
} from "node:http";
import { request as httpsRequest } from "node:https";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createClientMetadataFetcher } from "./createClientMetadataFetcher.js";

/** No connection to an outside address can start, also after a regression */
vi.mock("node:https", () => ({
  request: vi.fn(() => {
    throw new Error("The test permits no HTTPS connection");
  }),
}));

const { fetchDocument } = createClientMetadataFetcher();

const DOCUMENT_URL = new URL("https://client.example.com/oauth/metadata.json");

const TOO_LARGE_DOCUMENT = JSON.stringify({ padding: "x".repeat(6 * 1024) });

let server: Server | undefined;

afterEach(async () => {
  vi.mocked(httpsRequest).mockClear();
  await new Promise((resolve) => server?.close(resolve) ?? resolve(null));
  server = undefined;
});

/** A local server answers the next request of the fetcher */
const answerNextRequest = async (listener: RequestListener) => {
  server = createServer(listener);
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));

  const { port } = server.address() as AddressInfo;
  vi.mocked(httpsRequest).mockImplementationOnce(((
    _url: URL,
    _options: unknown,
    callback: Parameters<typeof httpRequest>[2],
  ) =>
    httpRequest(
      `http://127.0.0.1:${port}`,
      { agent: false },
      callback,
    )) as typeof httpsRequest);
};

describe("the client metadata fetcher", () => {
  test("refuses an IP literal of a private, link-local or loopback address before a connection", async () => {
    for (const address of ["169.254.169.254", "10.0.0.1", "[::1]"])
      await expect(
        fetchDocument(new URL(`https://${address}/oauth/metadata.json`)),
        address,
      ).rejects.toThrow("is not permitted");

    expect(vi.mocked(httpsRequest)).not.toHaveBeenCalled();
  });

  test("refuses a redirect", async () => {
    await answerNextRequest((_request, response) => {
      response
        .writeHead(302, { location: "http://169.254.169.254/latest" })
        .end();
    });

    await expect(fetchDocument(DOCUMENT_URL)).rejects.toThrow(
      "The response has the status 302",
    );
  });

  test.each([{ hasLength: true }, { hasLength: false }])(
    "refuses a document of 6 KiB (with a Content-Length header: $hasLength)",
    async ({ hasLength }) => {
      await answerNextRequest((_request, response) => {
        response.writeHead(200, {
          "content-type": "application/json",
          // Without a length, the body comes in chunks
          ...(hasLength && {
            "content-length": Buffer.byteLength(TOO_LARGE_DOCUMENT),
          }),
        });
        response.end(TOO_LARGE_DOCUMENT);
      });

      await expect(fetchDocument(DOCUMENT_URL)).rejects.toThrow(
        "The document is too large",
      );
    },
  );
});
