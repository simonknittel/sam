import { createRemoteJWKSet, type JWTVerifyGetKey } from "jose";

const REQUEST_TIMEOUT_MILLISECONDS = 5_000;

/**
 * The host reads the key set again after this time. A new key is also read at
 * once: an unknown `kid` makes `jose` read the key set again (at most once in
 * `COOLDOWN_MILLISECONDS`).
 */
const MAXIMUM_AGE_MILLISECONDS = 10 * 60 * 1_000;

/** Bounds the requests of the key set when tokens with unknown keys arrive */
const COOLDOWN_MILLISECONDS = 30_000;

/**
 * The JSON Web Key Set of the service that signs the tokens. The first
 * verification reads it.
 */
export const createRemoteKeySet = (url: URL): JWTVerifyGetKey =>
  createRemoteJWKSet(url, {
    timeoutDuration: REQUEST_TIMEOUT_MILLISECONDS,
    cacheMaxAge: MAXIMUM_AGE_MILLISECONDS,
    cooldownDuration: COOLDOWN_MILLISECONDS,
  });
