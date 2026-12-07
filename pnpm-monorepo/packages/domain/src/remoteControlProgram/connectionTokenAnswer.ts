import * as z from "zod";
import { connectionTokenSchema } from "./protocol.js";

/** Longer than a `wss://` URL of a host */
const MAXIMUM_RELAY_URL_LENGTH = 2_048;

/** Far above the length of a citizen id */
const MAXIMUM_CITIZEN_ID_LENGTH = 100;

/**
 * The answer of the route of the connection tokens
 * (`RUNTIME_CONNECTION_TOKEN_PATH`) to the browser runtime and the desktop
 * companion. The shared test data has cases of it
 * (`remote-control-program-fixtures/connection-token-answers/`), thus a
 * change of a field fails a test of SAM and of the desktop companion.
 */
export const connectionTokenAnswerSchema = z.object({
  /** For the `hello` or the `token_renewal`. Never log it. */
  token: connectionTokenSchema,
  /**
   * The WebSocket URL of the relay service. Null when the app has no relay
   * service: then the browser runtime works only on the machine.
   */
  relay_url: z
    .url({ protocol: /^wss?$/ })
    .max(MAXIMUM_RELAY_URL_LENGTH)
    .nullable(),
  /**
   * The citizen of the user, the owner of the runtime. The desktop companion
   * keeps its local access layer for each citizen.
   */
  citizen_id: z.string().min(1).max(MAXIMUM_CITIZEN_ID_LENGTH),
});

export type ConnectionTokenAnswer = z.output<
  typeof connectionTokenAnswerSchema
>;
