import { generateKeyPairSync } from "node:crypto";
import { describe, expect, test } from "vitest";
import {
  createEmbedJsonWebKeySet,
  createEmbedSigningKey,
} from "./embedSigningKey";

const generateBase64EncodedPrivateKeyPem = (namedCurve: string) => {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve });
  const pem = privateKey.export({ format: "pem", type: "pkcs8" }) as string;

  return Buffer.from(pem).toString("base64");
};

describe("embed signing key", () => {
  test("rejects a key of the wrong curve", async () => {
    await expect(
      createEmbedSigningKey(generateBase64EncodedPrivateKeyPem("secp384r1")),
    ).rejects.toThrow();
  });
});

describe("embed JWKS", () => {
  test("is empty but structurally valid without a configured key", () => {
    expect(createEmbedJsonWebKeySet(null)).toEqual({ keys: [] });
  });
});
