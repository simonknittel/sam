import { env } from "@/env";
import {
  createPusherClient,
  getPusherServerAddress,
  type PusherClient,
} from "@sam-monorepo/infrastructure";

/** A ban waits for the termination of the connections of the user */
const REQUEST_TIMEOUT_MILLISECONDS = 5_000;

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
    ...getPusherServerAddress({
      host: env.PUSHER_CHANNELS_HOST,
      port: env.PUSHER_CHANNELS_PORT,
      securePort: env.PUSHER_CHANNELS_SECURE_PORT,
      internalUrl: env.PUSHER_CHANNELS_INTERNAL_URL,
    }),
    timeoutMilliseconds: REQUEST_TIMEOUT_MILLISECONDS,
  });
}
