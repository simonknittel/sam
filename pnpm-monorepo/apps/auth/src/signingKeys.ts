import { SIGNING_KEY_ALGORITHM } from "@sam-monorepo/application";
import { calculateJwkThumbprint, exportJWK, type JWK } from "jose";
import { createPrivateKey } from "node:crypto";

const readSigningKey = async (encodedPem: string): Promise<JWK> => {
  let jwk: JWK;
  try {
    jwk = await exportJWK(
      createPrivateKey(Buffer.from(encodedPem, "base64").toString("utf8")),
    );
  } catch {
    // Without the cause, thus no part of the key reaches a log
    throw new Error("A value of AUTH_SIGNING_KEYS is not a private key");
  }
  if (jwk.kty !== "EC" || jwk.crv !== "P-256")
    throw new Error("A value of AUTH_SIGNING_KEYS is not an EC P-256 key");

  return {
    ...jwk,
    alg: SIGNING_KEY_ALGORITHM,
    use: "sig",
    kid: await calculateJwkThumbprint(jwk),
  };
};

/** The private keys of `AUTH_SIGNING_KEYS`. The first one signs. */
export const readSigningKeys = (encodedPems: readonly string[]) =>
  Promise.all(encodedPems.map(readSigningKey));
