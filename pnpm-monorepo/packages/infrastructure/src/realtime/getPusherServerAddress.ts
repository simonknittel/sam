import type { PusherClientOptions } from "./createPusherClient.js";

export interface PusherServerSettings {
  readonly host: string;
  readonly port: number;
  /** The port with TLS. It replaces `port`. */
  readonly securePort: number | undefined;
  /**
   * The address for the requests of the server, for example on a private
   * network. Without it, the server uses the address of the browser.
   */
  readonly internalUrl: string | undefined;
}

export const getPusherServerAddress = ({
  host,
  port,
  securePort,
  internalUrl,
}: PusherServerSettings): Pick<
  PusherClientOptions,
  "host" | "port" | "useTls"
> => {
  if (internalUrl) {
    const url = new URL(internalUrl);
    const useTls = url.protocol === "https:";
    const defaultPort = useTls ? 443 : 80;
    return {
      host: url.hostname,
      port: Number(url.port) || defaultPort,
      useTls,
    };
  }

  return { host, port: securePort || port, useTls: Boolean(securePort) };
};
