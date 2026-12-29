import * as z from "zod";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import { requireAppLoginClient } from "./appLogin.js";
import { MAX_OPAQUE_TOKEN_LENGTH, MAX_URL_LENGTH } from "./constants.js";
import { revokeGrant } from "./revokeGrant.js";
import { hashOpaqueToken } from "./secrets.js";

/** The form fields of a revocation request (RFC 7009 section 2.1) */
export const revokeTokenInputSchema = z.object({
  /** The desktop companion revokes only its refresh token */
  token: z.string().min(1).max(MAX_OPAQUE_TOKEN_LENGTH),
  client_id: z.string().min(1).max(MAX_URL_LENGTH),
});

/**
 * Token revocation (RFC 7009): a refresh token revokes its grant, thus the
 * client is disconnected. The server answers in the same way for an unknown
 * token and a token of a different client (RFC 7009 section 2.2).
 *
 * @throws OAuthTokenError for a client that is not known
 */
export const revokeToken = (
  context: ApplicationContext,
  input: z.infer<typeof revokeTokenInputSchema>,
): Promise<void> =>
  withSpan(context, "revokeToken", async () => {
    requireAppLoginClient(context, input.client_id);

    const refreshToken = await context.prisma.oAuthRefreshToken.findUnique({
      where: { tokenHash: hashOpaqueToken(input.token) },
      select: { grant: { select: { id: true, userId: true, clientId: true } } },
    });
    if (refreshToken?.grant.clientId !== input.client_id) return;

    const { grant } = refreshToken;
    await revokeGrant(context, {
      grantId: grant.id,
      clientId: grant.clientId,
      // The client revokes the grant for its user
      revokedById: grant.userId,
      auditCreatedById: grant.userId,
    });
  });
