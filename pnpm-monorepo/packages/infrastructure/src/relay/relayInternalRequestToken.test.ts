import {
  KeySetUnavailableError,
  SIGNING_KEY_ALGORITHM,
} from "@sam-monorepo/application";
import { errors, exportJWK } from "jose";
import { generateKeyPairSync } from "node:crypto";
import { expect, test } from "vitest";
import {
  RelayInternalOperation,
  RelayInternalRequestTokenError,
  signRelayInternalRequestToken,
  verifyRelayInternalRequestToken,
} from "./relayInternalRequestToken.js";

const ISSUER = "https://sam.example.com";

test("a token is valid only with the key of the app, and a key set that cannot be read is an error of the host", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  const token = await signRelayInternalRequestToken({
    signingKey: {
      privateKey,
      publicJwk: await exportJWK(publicKey),
      keyId: "test-key",
      algorithm: SIGNING_KEY_ALGORITHM,
    },
    issuer: ISSUER,
    request: {
      operation: RelayInternalOperation.DisconnectUser,
      userId: "user-1",
    },
  });
  const verify = (
    operation: RelayInternalOperation,
    key: () => Promise<typeof publicKey> = async () => publicKey,
  ) =>
    verifyRelayInternalRequestToken({ token, key, issuer: ISSUER, operation });

  await expect(verify(RelayInternalOperation.DisconnectUser)).resolves.toEqual({
    operation: RelayInternalOperation.DisconnectUser,
    userId: "user-1",
  });
  await expect(
    verify(
      RelayInternalOperation.DisconnectUser,
      async () => generateKeyPairSync("ec", { namedCurve: "P-256" }).publicKey,
    ),
  ).rejects.toThrow(RelayInternalRequestTokenError);

  // Like the remote key set of `jose` after a timeout
  await expect(
    verify(RelayInternalOperation.DisconnectUser, async () => {
      throw new errors.JWKSTimeout();
    }),
  ).rejects.toThrow(KeySetUnavailableError);
});

test("a token of an action request carries the request, and is valid only for its endpoint", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  const request = {
    operation: RelayInternalOperation.RequestAction,
    requestId: "0b6f4f2e-3c1d-4a5b-8e7f-9a0b1c2d3e4f",
    ownerCitizenId: "owner1",
    requesterCitizenId: "requester1",
    actionName: "v_invoke_ping",
    holdMilliseconds: 500,
  } as const;
  const token = await signRelayInternalRequestToken({
    signingKey: {
      privateKey,
      publicJwk: await exportJWK(publicKey),
      keyId: "test-key",
      algorithm: SIGNING_KEY_ALGORITHM,
    },
    issuer: ISSUER,
    request,
  });
  const verify = (operation: RelayInternalOperation) =>
    verifyRelayInternalRequestToken({
      token,
      key: async () => publicKey,
      issuer: ISSUER,
      operation,
    });

  await expect(verify(RelayInternalOperation.RequestAction)).resolves.toEqual(
    request,
  );
  await expect(verify(RelayInternalOperation.DisconnectUser)).rejects.toThrow(
    RelayInternalRequestTokenError,
  );
});
