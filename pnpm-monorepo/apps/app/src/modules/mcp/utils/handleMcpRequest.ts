import "server-only";

import { env } from "@/env";
import { getMcpApplicationContext } from "@/modules/application";
import { log } from "@/modules/logging";
import { createMcpRequestHandler } from "@sam-monorepo/mcp";

const handler = createMcpRequestHandler({
  serverVersion: String(env.RELEASE_NUMBER ?? "development"),
  onerror: (error) => {
    // The SDK also calls it for each request that it refuses, for example a
    // request of the legacy `initialize` handshake. Thus a warning, and only
    // the message: the error can contain data of the request.
    log.warn("The MCP handler refused a request or failed", {
      reason: error.message,
    });
  },
  createGrantContext: getMcpApplicationContext,
});

export const handleMcpRequest = async (request: Request) => {
  const authentication = await handler.authenticate(
    getMcpApplicationContext(),
    request,
  );

  return authentication instanceof Response
    ? authentication
    : handler.handle(request, authentication);
};
