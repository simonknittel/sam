import { expect, test } from "vitest";
import { createClientMetadataDocumentSchema } from "./clientMetadataDocument.js";

const DOCUMENT = {
  client_id: "https://client.example/metadata",
  client_name: "Client",
  redirect_uris: ["https://client.example/callback"],
};

test.each([
  [undefined, true],
  ["none", true],
  ["client_secret_basic", false],
])(
  "with the method %s of the client, it can connect: %s",
  (method, isValid) => {
    expect(
      createClientMetadataDocumentSchema(DOCUMENT.client_id).safeParse({
        ...DOCUMENT,
        token_endpoint_auth_method: method,
      }).success,
    ).toBe(isValid);
  },
);
