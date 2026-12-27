import { expect, test } from "../fixtures/test";

/**
 * statistics.spec.ts and external-apps.spec.ts assert the token in the `src` of
 * an iframe.
 */
test("JWKS is publicly readable without a session", async ({ request }) => {
  const response = await request.get("/.well-known/jwks.json");

  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain(
    "application/jwk-set+json",
  );

  const body = (await response.json()) as {
    keys: Record<string, unknown>[];
  };

  expect(body.keys).toHaveLength(1);
  expect(body.keys[0]).toMatchObject({
    kty: "EC",
    crv: "P-256",
    alg: "ES256",
    use: "sig",
    kid: expect.any(String),
  });

  // "d" is the private scalar of an EC key and must never be published
  expect(Object.keys(body.keys[0]!)).not.toContain("d");
});
