import { expect, test } from "vitest";
import { createEmbedJsonWebKeySet } from "./embedSigningKey";

test("the JWKS is empty but structurally valid without a configured key", () => {
  expect(createEmbedJsonWebKeySet(null)).toEqual({ keys: [] });
});
