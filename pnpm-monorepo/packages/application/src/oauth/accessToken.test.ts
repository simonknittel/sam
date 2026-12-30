import { createLocalJWKSet, type JWTVerifyGetKey } from "jose";
import { beforeAll, expect, test } from "vitest";
import { signTestAccessToken } from "../../test/accessToken.js";
import { createTestSigningKey } from "../../test/signingKey.js";
import { createApplicationUrls, type SigningKey } from "../context.js";
import { verifyAccessToken } from "./accessToken.js";
import { InvalidTokenError, SigningKeyUnavailableError } from "./errors.js";
import { OAuthResource } from "./resources.js";

const GRANT = {
  id: "grant",
  userId: "user",
  clientId: "https://claude.ai/oauth/mcp-oauth-client-metadata",
  scope: "mcp",
};

const createUrls = (authBaseUrl = "https://auth.example.com") =>
  createApplicationUrls({
    baseUrl: "https://sam.example.com",
    publicUploadBaseUrl: "",
    services: { apiBaseUrl: "https://api.example.com", authBaseUrl },
  });

let signingKey: SigningKey;
let token: string;

beforeAll(async () => {
  signingKey = await createTestSigningKey();
  token = await signTestAccessToken({
    signingKey,
    urls: createUrls(),
    grant: GRANT,
  });
});

/** The API service: it has only the key set of the authentication service */
const createContext = ({
  urls = createUrls(),
  accessTokenVerificationKey = createLocalJWKSet({
    keys: [{ ...signingKey.publicJwk, kid: signingKey.keyId }],
  }),
}: {
  readonly urls?: ReturnType<typeof createUrls>;
  readonly accessTokenVerificationKey?: JWTVerifyGetKey;
} = {}) => ({ urls, now: () => new Date(), accessTokenVerificationKey });

test("a signed token verifies with its claims", async () => {
  const verifiedToken = await verifyAccessToken(
    createContext(),
    token,
    OAuthResource.Mcp,
  );

  expect(verifiedToken).toMatchObject({
    userId: GRANT.userId,
    grantId: GRANT.id,
    clientId: GRANT.clientId,
    scopes: ["mcp"],
  });
  expect(verifiedToken.resource.href).toBe("https://api.example.com/mcp");
  expect(verifiedToken.expiresAt).toBeGreaterThan(Date.now() / 1000);
});

test("refuses a token of a different resource or issuer", async () => {
  await expect(
    verifyAccessToken(
      createContext(),
      token,
      OAuthResource.RemoteControlProgram,
    ),
  ).rejects.toThrow(InvalidTokenError);

  await expect(
    verifyAccessToken(
      createContext({ urls: createUrls("https://other.example.com") }),
      token,
      OAuthResource.Mcp,
    ),
  ).rejects.toThrow(InvalidTokenError);
});

test("a key set that cannot be read is no invalid token: the client keeps the token and tries again", async () => {
  await expect(
    verifyAccessToken(
      createContext({
        accessTokenVerificationKey: () =>
          Promise.reject(new TypeError("fetch failed")),
      }),
      token,
      OAuthResource.Mcp,
    ),
  ).rejects.toThrow(SigningKeyUnavailableError);
});
