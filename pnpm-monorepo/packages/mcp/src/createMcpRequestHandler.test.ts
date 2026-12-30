import {
  createApplicationUrls,
  type ApplicationContext,
} from "@sam-monorepo/application";
import { expect, test } from "vitest";
import { createMcpRequestHandler } from "./createMcpRequestHandler.js";

/** The tests stop before the token check, thus only the URLs are necessary */
const context = {
  urls: createApplicationUrls({
    baseUrl: "https://sam.example.com",
    publicUploadBaseUrl: "https://uploads.example.com",
    services: {
      apiBaseUrl: "https://sam-api.example.com",
      authBaseUrl: "https://sam-auth.example.com",
    },
  }),
} as unknown as ApplicationContext;

const { authenticate } = createMcpRequestHandler({
  serverVersion: "1.0.0",
  onerror: () => undefined,
  createGrantContext: () => context,
});

const authenticateRequestToHost = async (host: string) => {
  const response = await authenticate(
    context,
    new Request(context.urls.mcpResourceUrl, {
      method: "POST",
      headers: { host },
    }),
  );
  if (!(response instanceof Response))
    throw new Error("The handler accepted the request");

  return response;
};

test("a request without a token gets the challenge with the metadata URL and the scope", async () => {
  const response = await authenticateRequestToHost("sam-api.example.com");

  expect(response.status).toBe(401);
  const challenge = response.headers.get("www-authenticate");
  expect(challenge).toContain('error="invalid_token"');
  expect(challenge).toContain('scope="mcp"');
  expect(challenge).toContain(
    'resource_metadata="https://sam-api.example.com/.well-known/oauth-protected-resource/mcp"',
  );
});

test("a request with the host of a different site is refused before the token check", async () => {
  const response = await authenticateRequestToHost("sam.example.com");

  expect(response.status).toBe(403);
  expect(response.headers.get("www-authenticate")).toBeNull();
});
