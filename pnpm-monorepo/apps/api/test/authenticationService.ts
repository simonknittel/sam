import {
  issueAccessToken,
  type ApplicationContext,
} from "@sam-monorepo/application";
import { prisma } from "@sam-monorepo/database";
import { OAuthProviderRecordKind } from "@sam-monorepo/database/client";
import { createPublicKey } from "node:crypto";
import { createTestSigningKey } from "../../../packages/application/test/signingKey.js";
import { API_URLS } from "./apiHarness.js";

export const MCP_CLIENT_ID = "https://client.example.com/oauth/metadata.json";

interface TokenOptions {
  /** The time of the issue. The token is valid for one hour. */
  readonly issuedAt?: Date;
}

/**
 * The consent and the token endpoint of the authentication service, with its
 * own key
 */
export const createAuthenticationService = async () => {
  const signingKey = await createTestSigningKey();
  const publicKey = createPublicKey(signingKey.privateKey);
  const accessTokenVerificationKey: ApplicationContext["accessTokenVerificationKey"] =
    () => publicKey;

  return {
    accessTokenVerificationKey,
    /** A connection of a client with its refresh token */
    connect: async (userId: string, clientId = MCP_CLIENT_ID) => {
      const grant = await prisma.oAuthGrant.create({
        data: {
          userId,
          clientId,
          clientName: "Client",
          redirectHost: "client.example.com",
          scope: "mcp",
          resource: API_URLS.mcpResourceUrl.href,
          providerRecords: {
            create: {
              idHash: `${userId}-${clientId}`,
              kind: OAuthProviderRecordKind.RefreshToken,
              payload: {},
              expiresAt: new Date("2100-01-01T00:00:00.000Z"),
            },
          },
        },
      });

      return {
        grantId: grant.id,
        issueAccessToken: ({ issuedAt = new Date() }: TokenOptions = {}) =>
          issueAccessToken(
            {
              signingKey: async () => signingKey,
              urls: API_URLS,
              now: () => issuedAt,
            },
            grant,
          ),
      };
    },
  };
};
