import { parseSigningKey } from "@sam-monorepo/infrastructure";
import { exportJWK, type JWK } from "jose";

/** The private keys of `AUTH_SIGNING_KEYS`. The first one signs. */
export const readSigningKeys = (encodedPems: readonly string[]) =>
  Promise.all(
    encodedPems.map(async (encodedPem): Promise<JWK> => {
      const { privateKey, keyId, algorithm } =
        await parseSigningKey(encodedPem);

      return {
        ...(await exportJWK(privateKey)),
        alg: algorithm,
        use: "sig",
        kid: keyId,
      };
    }),
  );
