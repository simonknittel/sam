import {
  ApiRequestHeader,
  BEARER_PREFIX,
} from "@sam-monorepo/api-contract/routes";
import {
  authenticateSession,
  type Actor,
  type ApplicationContext,
  type SessionCredentials,
} from "@sam-monorepo/application";
import type { FastifyRequest } from "fastify";
import { hash, timingSafeEqual } from "node:crypto";

/** The request has no valid credentials. The message goes to the caller. */
export class UnauthenticatedError extends Error {
  override readonly name = "UnauthenticatedError";
}

/** The same length for each secret, which `timingSafeEqual()` needs */
const digest = (secret: string) => hash("sha256", secret, "buffer");

const readHeader = (request: FastifyRequest, name: ApiRequestHeader) => {
  const value = request.headers[name];
  return typeof value === "string" ? value : null;
};

const readSessionCredentials = (
  request: FastifyRequest,
): SessionCredentials => {
  const authorization = readHeader(request, ApiRequestHeader.Authorization);
  if (!authorization?.startsWith(BEARER_PREFIX))
    throw new UnauthenticatedError("The session token is missing");

  return {
    sessionToken: authorization.slice(BEARER_PREFIX.length),
    adminMode: readHeader(request, ApiRequestHeader.AdminMode) === "true",
    assumedUserId: readHeader(request, ApiRequestHeader.AssumedUserId),
  };
};

/**
 * A lookup that waits longer, for example on a dead connection to the
 * database, must not block the later reads of the session
 */
const MAXIMUM_SHARED_LOOKUP_MILLISECONDS = 2_000;

interface AuthenticationOptions {
  readonly context: ApplicationContext;
  readonly serviceCredential: string;
}

/**
 * Gives the actor of a request. The request needs the credential of the
 * calling host and the session token of a user. The roles come from the
 * database for each request, thus a ban or a changed role applies at once.
 *
 * @throws UnauthenticatedError without the valid credentials
 * @throws ForbiddenError when the user does not have the clearance of the app
 */
export const createRequestAuthentication = ({
  context,
  serviceCredential,
}: AuthenticationOptions) => {
  const expectedDigest = digest(serviceCredential);

  /**
   * One page of the app sends many reads at the same time. The reads that wait
   * for the same lookup share its result. A write always makes its own lookup.
   */
  const lookupsOfReads = new Map<
    string,
    { readonly actor: Promise<Actor | null>; readonly startedAt: number }
  >();

  const findActorOfRead = (credentials: SessionCredentials) => {
    const key = JSON.stringify(credentials);
    const startedAt = performance.now();
    const runningLookup = lookupsOfReads.get(key);
    if (
      runningLookup &&
      startedAt - runningLookup.startedAt < MAXIMUM_SHARED_LOOKUP_MILLISECONDS
    )
      return runningLookup.actor;

    const lookup = {
      startedAt,
      actor: authenticateSession(context, credentials).finally(() => {
        if (lookupsOfReads.get(key) === lookup) lookupsOfReads.delete(key);
      }),
    };
    lookupsOfReads.set(key, lookup);
    return lookup.actor;
  };

  return async (request: FastifyRequest): Promise<Actor> => {
    const credential = readHeader(request, ApiRequestHeader.ServiceCredential);
    if (!credential || !timingSafeEqual(digest(credential), expectedDigest))
      throw new UnauthenticatedError("The service credential is not valid");

    const credentials = readSessionCredentials(request);
    const actor = await (request.method === "GET"
      ? findActorOfRead(credentials)
      : authenticateSession(context, credentials));
    if (!actor) throw new UnauthenticatedError("The session is not valid");

    actor.requireClearance();

    return actor;
  };
};
