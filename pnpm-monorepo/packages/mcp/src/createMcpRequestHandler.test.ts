import {
  CLIENT_CAPABILITIES_META_KEY,
  CLIENT_INFO_META_KEY,
  PROTOCOL_VERSION_META_KEY,
} from "@modelcontextprotocol/server";
import type { ApplicationContext } from "@sam-monorepo/application";
import { describe, expect, test } from "vitest";
import { createMcpRequestHandler } from "./createMcpRequestHandler.js";

/** The SDK exports only the constant of the legacy revisions */
const PROTOCOL_VERSION = "2026-07-28";

const baseUrl = new URL("http://localhost");
const mcpResourceUrl = new URL("/api/mcp", baseUrl);

/** The tests stop before the token check, thus only the URLs are necessary */
const context = {
  urls: {
    baseUrl,
    issuer: baseUrl.origin,
    mcpResourceUrl,
    publicUploadBaseUrl: baseUrl.origin,
  },
} as unknown as ApplicationContext;

const handleRequest = createMcpRequestHandler({
  serverVersion: "1.0.0",
  onerror: () => undefined,
});

const callGetUser = (headers: Record<string, string>) =>
  handleRequest(
    context,
    new Request(mcpResourceUrl, {
      method: "POST",
      headers: {
        host: "localhost",
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": PROTOCOL_VERSION,
        "mcp-method": "tools/call",
        "mcp-name": "get_user",
        ...headers,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "get_user",
          arguments: {},
          _meta: {
            [PROTOCOL_VERSION_META_KEY]: PROTOCOL_VERSION,
            [CLIENT_INFO_META_KEY]: { name: "test", version: "1.0.0" },
            [CLIENT_CAPABILITIES_META_KEY]: {},
          },
        },
      }),
    }),
  );

describe("authentication", () => {
  test("a request without a token gets the challenge with the metadata URL and the scope", async () => {
    const response = await callGetUser({});

    expect(response.status).toBe(401);
    const challenge = response.headers.get("www-authenticate");
    expect(challenge).toContain('error="invalid_token"');
    expect(challenge).toContain('scope="mcp"');
    expect(challenge).toContain(
      'resource_metadata="http://localhost/.well-known/oauth-protected-resource/api/mcp"',
    );
  });

  test("a request with the host of a different site is refused before the token check", async () => {
    const response = await callGetUser({ host: "attacker.example" });

    expect(response.status).toBe(403);
    expect(response.headers.get("www-authenticate")).toBeNull();
  });
});
