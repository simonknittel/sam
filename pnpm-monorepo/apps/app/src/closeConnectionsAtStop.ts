import diagnosticsChannel from "node:diagnostics_channel";
import type { ServerResponse } from "node:http";

/**
 * Next.js ends the process when no connection is open. A proxy does not know
 * about the stop and continues to send requests through its open connections,
 * thus the process would not end. With this header, the proxy closes the
 * connection after the response.
 */
process.once("SIGTERM", () => {
  diagnosticsChannel.subscribe("http.server.request.start", (message) => {
    const { response } = message as { readonly response: ServerResponse };
    response.setHeader("Connection", "close");
  });
});
