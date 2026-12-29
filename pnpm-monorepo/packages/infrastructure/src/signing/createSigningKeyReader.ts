import {
  SIGNING_KEY_ALGORITHM,
  type ApplicationContext,
  type SigningKey,
} from "@sam-monorepo/application";
import { calculateJwkThumbprint, exportJWK } from "jose";
import { createPrivateKey, createPublicKey } from "node:crypto";

const readPrivateKey = (base64EncodedPrivateKeyPem: string) => {
  try {
    return createPrivateKey(
      Buffer.from(base64EncodedPrivateKeyPem, "base64").toString("utf8"),
    );
  } catch {
    // Without the cause, thus no part of the key reaches a log
    throw new Error("The signing key is not a private key");
  }
};

/**
 * The base64 wrapper around the PKCS#8 PEM exists so the value survives
 * single-line environment variable editors
 */
export const parseSigningKey = async (
  base64EncodedPrivateKeyPem: string,
): Promise<SigningKey> => {
  const privateKey = readPrivateKey(base64EncodedPrivateKeyPem);
  const publicJwk = await exportJWK(createPublicKey(privateKey));

  if (publicJwk.kty !== "EC" || publicJwk.crv !== "P-256")
    throw new Error(
      `The signing key must be an EC P-256 key for ${SIGNING_KEY_ALGORITHM}`,
    );

  return {
    privateKey,
    publicJwk,
    // The thumbprint (RFC 7638) comes from the key, thus the `kid` of a token
    // and the `kid` in the JWKS cannot be different
    keyId: await calculateJwkThumbprint(publicJwk),
    algorithm: SIGNING_KEY_ALGORITHM,
  };
};

/**
 * The key cannot change while the process runs, thus the first call reads it
 * for all calls. An incorrect key makes each call throw: only a missing key
 * means that the features with the key are off.
 */
export const createSigningKeyReader = (
  base64EncodedPrivateKeyPem: string | undefined,
): ApplicationContext["signingKey"] => {
  let signingKey: Promise<SigningKey | null> | undefined;

  return () =>
    (signingKey ??= base64EncodedPrivateKeyPem
      ? parseSigningKey(base64EncodedPrivateKeyPem)
      : Promise.resolve(null));
};
