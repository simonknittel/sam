import {
  AuditEventType,
  USER_AGENT_MAXIMUM_LENGTH,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import {
  getOAuthResourceOfClient,
  getOAuthResourceScope,
  getOAuthResourceUrl,
  requireOAuthResourceUse,
} from "./resources.js";

/** The login service verified the client and the redirect URI */
export interface CreateGrantInput {
  /** Selects the resource and the scope of the grant */
  readonly clientId: string;
  readonly clientName: string;
  readonly redirectUri: string;
  /** See `grantCustomNameSchema` */
  readonly customName: string | null;
  readonly userAgent: string | null;
}

/**
 * A private-use scheme of a native app has no host, thus the list of the
 * connected clients shows the scheme
 */
const getRedirectHost = (redirectUri: string) => {
  const url = new URL(redirectUri);

  return url.hostname || url.protocol.replace(/:$/, "");
};

/**
 * The consent of the user. Each consent gives a new grant, also for a client
 * that the user connected before.
 *
 * @throws ForbiddenError without the clearance or the permission of the
 * resource
 */
export const createGrant = (
  context: ApplicationContext,
  actor: Actor,
  {
    clientId,
    clientName,
    redirectUri,
    customName,
    userAgent,
  }: CreateGrantInput,
): Promise<{ readonly grantId: string }> =>
  withSpan(context, "createGrant", async () => {
    const resource = getOAuthResourceOfClient(context, clientId);
    actor.requireClearance();
    requireOAuthResourceUse(actor, resource);

    const { id: grantId } = await context.prisma.oAuthGrant.create({
      data: {
        userId: actor.userId,
        clientId,
        clientName,
        customName,
        redirectHost: getRedirectHost(redirectUri),
        userAgent: userAgent?.slice(0, USER_AGENT_MAXIMUM_LENGTH) ?? null,
        scope: getOAuthResourceScope(resource),
        resource: getOAuthResourceUrl(context, resource).href,
      },
      select: { id: true },
    });

    await context.audit.create([
      {
        type: AuditEventType.OAUTH_GRANT_CREATED_V2,
        data: {
          grantId,
          clientId,
          clientName,
          customName,
          disabledToolNames: [],
        },
        createdById: actor.userId,
      },
    ]);

    return { grantId };
  });
