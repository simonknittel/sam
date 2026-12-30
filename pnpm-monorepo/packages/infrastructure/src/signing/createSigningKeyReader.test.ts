import { generateKeyPairSync } from "node:crypto";
import { expect, test } from "vitest";
import { createSigningKeyReader } from "./createSigningKeyReader.js";

const createBase64EncodedPrivateKeyPem = (namedCurve: string) =>
  Buffer.from(
    generateKeyPairSync("ec", { namedCurve }).privateKey.export({
      format: "pem",
      type: "pkcs8",
    }),
  ).toString("base64");

test("refuses a key of the wrong curve at each call", async () => {
  const readSigningKey = createSigningKeyReader(
    createBase64EncodedPrivateKeyPem("secp384r1"),
  );

  await expect(readSigningKey()).rejects.toThrow("P-256");
  await expect(readSigningKey()).rejects.toThrow("P-256");
});
