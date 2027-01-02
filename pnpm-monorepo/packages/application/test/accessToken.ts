import { SignJWT } from "jose";
import { randomUUID } from "node:crypto";
import type { ApplicationContext, SigningKey } from "../src/context.js";
import {
  getOAuthResourceOfClient,
  getOAuthResourceUrl,
} from "../src/oauth/resources.js";

interface TestAccessTokenOptions {
  readonly signingKey: SigningKey;
  readonly urls: ApplicationContext["urls"];
  readonly grant: {
    readonly id: string;
    readonly userId: string;
    readonly clientId: string;
    readonly scope: string;
  };
  /** The token is valid for one hour */
  readonly issuedAt?: Date;
}

/** An access token like a token of the authentication service */
export const signTestAccessToken = ({
  signingKey,
  urls,
  grant,
  issuedAt = new Date(),
}: TestAccessTokenOptions) => {
  const issuedAtInSeconds = Math.floor(issuedAt.getTime() / 1000);

  return new SignJWT({
    client_id: grant.clientId,
    scope: grant.scope,
    grant_id: grant.id,
  })
    .setProtectedHeader({
      alg: signingKey.algorithm,
      kid: signingKey.keyId,
      typ: "at+jwt",
    })
    .setIssuer(urls.accessTokenIssuer)
    .setAudience(
      getOAuthResourceUrl({ urls }, getOAuthResourceOfClient(grant.clientId))
        .href,
    )
    .setSubject(grant.userId)
    .setJti(randomUUID())
    .setIssuedAt(issuedAtInSeconds)
    .setExpirationTime(issuedAtInSeconds + 60 * 60)
    .sign(signingKey.privateKey);
};
