import { env } from "@/env";
import {
  createPusherClient,
  type PusherClient,
} from "@sam-monorepo/infrastructure";

/** A ban waits for the termination of the connections of the user */
const REQUEST_TIMEOUT_MILLISECONDS = 5_000;

const getServerAddress = () => {
  if (env.PUSHER_CHANNELS_INTERNAL_URL) {
    const { hostname, port, protocol } = new URL(
      env.PUSHER_CHANNELS_INTERNAL_URL,
    );
    const useTls = protocol === "https:";
    const defaultPort = useTls ? 443 : 80;
    return { host: hostname, port: Number(port) || defaultPort, useTls };
  }

  return {
    host: env.PUSHER_CHANNELS_HOST,
    port: env.PUSHER_CHANNELS_SECURE_PORT || env.PUSHER_CHANNELS_PORT,
    useTls: Boolean(env.PUSHER_CHANNELS_SECURE_PORT),
  };
};

export let channelsClient: PusherClient | null = null;

if (
  env.PUSHER_CHANNELS_APP_ID &&
  env.PUSHER_CHANNELS_APP_KEY &&
  env.PUSHER_CHANNELS_APP_SECRET &&
  env.PUSHER_CHANNELS_HOST &&
  env.PUSHER_CHANNELS_PORT
) {
  channelsClient = createPusherClient({
    appId: env.PUSHER_CHANNELS_APP_ID,
    key: env.PUSHER_CHANNELS_APP_KEY,
    secret: env.PUSHER_CHANNELS_APP_SECRET,
    ...getServerAddress(),
    timeoutMilliseconds: REQUEST_TIMEOUT_MILLISECONDS,
  });
}
