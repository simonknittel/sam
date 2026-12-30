import {
  AuditEventType,
  getSettingFamilyKey,
  SettingFamily,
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

/** The authentication service verified the client and the redirect URI */
export interface CreateGrantInput {
  /** Selects the resource and the scope of the grant */
  readonly clientId: string;
  readonly clientName: string;
  readonly redirectUri: string;
  /** See `grantCustomNameSchema` */
  readonly customName: string | null;
  /**
   * The caller makes sure that the tools and the groups exist. Only a grant of
   * the MCP server has them.
   */
  readonly disabledToolNames: readonly string[];
  readonly disabledToolGroups: readonly string[];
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
    disabledToolNames,
    disabledToolGroups,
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
        // The audit event of the grant holds these switches
        settings: {
          createMany: {
            data: [
              ...disabledToolNames.map((toolName) =>
                getSettingFamilyKey(SettingFamily.McpTool, toolName),
              ),
              ...disabledToolGroups.map((toolGroup) =>
                getSettingFamilyKey(SettingFamily.McpToolGroup, toolGroup),
              ),
            ].map((key) => ({
              key,
              value: false,
              updatedAt: context.now(),
              updatedById: actor.citizen?.id ?? null,
            })),
          },
        },
      },
      select: { id: true },
    });

    await context.audit.create([
      {
        type: AuditEventType.OAUTH_GRANT_CREATED_V3,
        data: {
          grantId,
          clientId,
          clientName,
          customName,
          disabledToolNames: [...disabledToolNames],
          disabledToolGroups: [...disabledToolGroups],
        },
        createdById: actor.userId,
      },
    ]);

    return { grantId };
  });
