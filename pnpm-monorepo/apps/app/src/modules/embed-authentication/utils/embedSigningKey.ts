import type { SigningKey } from "@sam-monorepo/application";
import type { JWK } from "jose";

export interface EmbedJsonWebKeySet {
  readonly keys: JWK[];
}

/**
 * Empty but structurally valid without a key: "this issuer currently publishes
 * no keys" is more useful to a verifier than an error.
 */
export const createEmbedJsonWebKeySet = (
  signingKey: SigningKey | null,
): EmbedJsonWebKeySet => {
  if (!signingKey) return { keys: [] };

  return {
    keys: [
      {
        ...signingKey.publicJwk,
        alg: signingKey.algorithm,
        use: "sig",
        kid: signingKey.keyId,
      },
    ],
  };
};
