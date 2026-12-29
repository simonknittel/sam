import {
  calculateJwkThumbprint,
  createLocalJWKSet,
  exportJWK,
  type JWTVerifyGetKey,
} from "jose";
import { generateKeyPairSync } from "node:crypto";
import { describe, expect, test } from "vitest";
import {
  createApplicationUrls,
  type ApplicationContext,
  type SigningKey,
} from "../context.js";
import { issueAccessToken, verifyAccessToken } from "./accessToken.js";
import { InvalidTokenError, SigningKeyUnavailableError } from "./errors.js";
import { OAuthResource } from "./resources.js";

const GRANT = {
  id: "grant",
  userId: "user",
  clientId: "https://claude.ai/oauth/mcp-oauth-client-metadata",
  scope: "mcp",
};

/** A P-256 key like the key of `EMBED_JWT_PRIVATE_KEY` */
const createSigningKey = async (): Promise<SigningKey> => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  const publicJwk = await exportJWK(publicKey);

  return {
    privateKey,
    publicJwk,
    keyId: await calculateJwkThumbprint(publicJwk),
    algorithm: "ES256",
  };
};

const createContext = (
  signingKey: SigningKey,
  baseUrl = "https://sam.example.com",
) =>
  ({
    urls: createApplicationUrls({ baseUrl, publicUploadBaseUrl: "" }),
    now: () => new Date(),
    signingKey: () => Promise.resolve(signingKey),
    accessTokenVerificationKey: null,
  }) as unknown as ApplicationContext;

describe("access tokens", () => {
  test("a signed token verifies with its claims", async () => {
    const context = createContext(await createSigningKey());
    const token = await issueAccessToken(context, GRANT);

    const verifiedToken = await verifyAccessToken(
      context,
      token,
      OAuthResource.Mcp,
    );

    expect(verifiedToken).toMatchObject({
      userId: GRANT.userId,
      grantId: GRANT.id,
      clientId: GRANT.clientId,
      scopes: ["mcp"],
    });
    expect(verifiedToken.resource.href).toBe("https://sam.example.com/api/mcp");
    expect(verifiedToken.expiresAt).toBeGreaterThan(Date.now() / 1000);
  });

  test("refuses a token of a different resource or issuer", async () => {
    const signingKey = await createSigningKey();
    const token = await issueAccessToken(createContext(signingKey), GRANT);

    await expect(
      verifyAccessToken(
        createContext(signingKey),
        token,
        OAuthResource.RemoteControlProgram,
      ),
    ).rejects.toThrow(InvalidTokenError);

    await expect(
      verifyAccessToken(
        createContext(signingKey, "https://other.example.com"),
        token,
        OAuthResource.Mcp,
      ),
    ).rejects.toThrow(InvalidTokenError);
  });

  test("a host without the private key verifies with the key set of the login service", async () => {
    const signingKey = await createSigningKey();
    const services = {
      apiBaseUrl: "https://api.example.com",
      authBaseUrl: "https://auth.example.com",
    };
    const urls = createApplicationUrls({
      baseUrl: "https://sam.example.com",
      publicUploadBaseUrl: "",
      services,
    });
    const token = await issueAccessToken(
      { ...createContext(signingKey), urls },
      GRANT,
    );
    const createApiContext = (accessTokenVerificationKey: JWTVerifyGetKey) => ({
      urls,
      now: () => new Date(),
      signingKey: () => Promise.resolve(null),
      accessTokenVerificationKey,
    });

    const { resource } = await verifyAccessToken(
      createApiContext(
        createLocalJWKSet({
          keys: [{ ...signingKey.publicJwk, kid: signingKey.keyId }],
        }),
      ),
      token,
      OAuthResource.Mcp,
    );
    expect(resource.href).toBe("https://api.example.com/mcp");

    // Not an invalid token: the client keeps it and tries again
    await expect(
      verifyAccessToken(
        createApiContext(() => Promise.reject(new TypeError("fetch failed"))),
        token,
        OAuthResource.Mcp,
      ),
    ).rejects.toThrow(SigningKeyUnavailableError);
  });

  test("refuses a token of a different key", async () => {
    const token = await issueAccessToken(
      createContext(await createSigningKey()),
      GRANT,
    );

    await expect(
      verifyAccessToken(
        createContext(await createSigningKey()),
        token,
        OAuthResource.Mcp,
      ),
    ).rejects.toThrow(InvalidTokenError);
  });
});
