import {
  connectionTokenAnswerSchema,
  RelayCloseReason,
  RUNTIME_CONNECTION_TOKEN_PATH,
} from "@sam-monorepo/domain";
import {
  ChannelEndReason,
  ConnectionTokenRefusedError,
  type ConnectionTokenGrant,
} from "@sam-monorepo/remote-control-program-runtime";
import * as z from "zod";

/** The 403 of a use case (`error`) and of the gate of the app (`message`) */
const forbiddenAnswerSchema = z.union([
  z.object({ error: z.literal("Forbidden") }),
  z.object({ message: z.literal("Forbidden") }),
]);

/**
 * A proxy in front of SAM can also answer with 403, for example while it
 * restarts. Only the body shows that the user has no access.
 */
const isRefusalOfSam = async (response: Response) =>
  response.status === 403 &&
  forbiddenAnswerSchema.safeParse(await response.json().catch(() => null))
    .success;

/**
 * The token source of the channel client: a token for one connection of the
 * runtime, and the URL of the relay. It throws `ConnectionTokenRefusedError`
 * for a 401 of the route (the session ended), for a 403 of SAM (for example
 * without `remoteControlProgram;use`, after a ban, or in an assumed session),
 * and for a token of a different citizen.
 *
 * The token request uses a route handler and not a server action: the URL of
 * a route stays the same after a deploy, thus a tab that is open during a
 * deploy continues to work. A server action also goes through the action
 * queue of the router.
 */
export const requestConnectionToken = async (
  runtimeId: string,
  citizenId: string,
  signal: AbortSignal,
): Promise<ConnectionTokenGrant> => {
  const response = await fetch(
    new URL(RUNTIME_CONNECTION_TOKEN_PATH, window.location.origin),
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ runtime_id: runtimeId }),
      cache: "no-store",
      // The channel client aborts the signal after
      // `RUNTIME_LIMITS.tokenRequestTimeoutMilliseconds`
      signal,
    },
  );

  if (response.status === 401)
    throw new ConnectionTokenRefusedError(ChannelEndReason.SessionExpired);
  if (await isRefusalOfSam(response))
    throw new ConnectionTokenRefusedError(RelayCloseReason.AccessDenied);
  if (!response.ok)
    throw new Error(`The token route answered with ${response.status}`);

  const body = connectionTokenAnswerSchema.parse(await response.json());

  // A login with a different account in a different tab changes the session
  // of all tabs. The runtime of this page must not upload as that citizen.
  if (body.citizen_id !== citizenId)
    throw new ConnectionTokenRefusedError(ChannelEndReason.CitizenChanged);

  return {
    token: body.token,
    relayUrl: body.relay_url === null ? null : new URL(body.relay_url),
  };
};
