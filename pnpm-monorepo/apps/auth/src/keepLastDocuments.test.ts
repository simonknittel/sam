import type { ClientMetadataFetcher } from "@sam-monorepo/application";
import { expect, test, vi } from "vitest";
import { keepLastDocuments } from "./keepLastDocuments.js";

test("the last document of a client bridges an outage, but not for an unknown client", async () => {
  const url = new URL("https://client.example/metadata");
  const fetchDocument = vi.fn<ClientMetadataFetcher["fetchDocument"]>();
  const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const fetcher = keepLastDocuments({ fetchDocument }, log);
  const outage = new Error("The response has the status 503");

  fetchDocument.mockRejectedValueOnce(outage);
  await expect(fetcher.fetchDocument(url)).rejects.toBe(outage);

  fetchDocument.mockResolvedValueOnce({
    body: "document",
    cacheControl: "max-age=60",
  });
  await fetcher.fetchDocument(url);
  fetchDocument.mockRejectedValueOnce(outage);

  expect(await fetcher.fetchDocument(url)).toEqual({
    body: "document",
    cacheControl: undefined,
  });
});
