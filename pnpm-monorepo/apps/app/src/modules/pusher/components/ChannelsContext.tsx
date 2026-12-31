"use client";

import type { User } from "@sam-monorepo/database/browser";
import Pusher from "pusher-js";
import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useState } from "react";

interface ChannelsContext {
  client: Pusher | null;
}

const ChannelsContext = createContext<ChannelsContext | undefined>(undefined);

interface Props {
  readonly children: ReactNode;
  readonly userId: User["id"];
  readonly appKey: string;
  readonly host: string;
  readonly port: number;
  /** With TLS. Without it, the browser connects to `port` without TLS. */
  readonly securePort: number | undefined;
}

export const ChannelsProvider = ({
  children,
  userId,
  appKey,
  host,
  port,
  securePort,
}: Props) => {
  const [client, setClient] = useState<Pusher | null>(null);

  useEffect(() => {
    if (!client) {
      const pusher = new Pusher(appKey, {
        cluster: "eu",
        wsHost: host,
        wsPort: port,
        wssPort: securePort,
        forceTLS: Boolean(securePort),
        // Soketi supports only WebSockets. By default, the client also tries
        // the HTTP transports of Pusher when the WebSocket fails. Soketi
        // answers these requests with 404, and CrowdSec can then ban the user.
        enabledTransports: ["ws", "wss"],
        userAuthentication: {
          endpoint: "/api/pusher/user-auth",
          transport: "ajax",
        },
        channelAuthorization: {
          endpoint: "/api/pusher/channel-auth",
          transport: "ajax",
        },
      });
      console.info("[Pusher] Channels client initialized.");

      // eslint-disable-next-line react-hooks/set-state-in-effect, react-you-might-not-need-an-effect/no-external-store-subscription -- The Pusher client connects on construction, so it can only be created inside an effect; consumers need the instance, which requires state.
      setClient(pusher);

      pusher.signin();
    }

    return () => {
      if (client) {
        client.disconnect();
        setClient(null);
        console.info("[Pusher] Channels client disconnected.");
      }
    };
  }, [userId, client, appKey, host, port, securePort]);

  const value = { client };

  return <ChannelsContext value={value}>{children}</ChannelsContext>;
};

export function useChannelsContext() {
  const context = useContext(ChannelsContext);
  if (!context) throw new Error("Provider missing!");
  return context;
}
