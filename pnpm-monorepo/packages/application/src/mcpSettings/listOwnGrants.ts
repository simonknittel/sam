import { SettingFamily } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  getSwitchedOffSettingsWhere,
  toSwitchedOffMembers,
} from "../settings/readSettings.js";
import { getOwnMcpGrantWhere } from "./ownMcpGrant.js";

/**
 * Each consent gives a new grant. This limit is far above the number of
 * clients that one person connects, and it keeps the list bounded.
 */
const MAXIMUM_GRANTS = 100;

export interface OwnGrant {
  readonly id: string;
  readonly clientId: string;
  /**
   * The only trusted identity of the client. The consent page shows the same
   * value.
   */
  readonly clientHost: string;
  readonly clientName: string;
  readonly customName: string | null;
  readonly redirectHost: string;
  readonly userAgent: string | null;
  readonly createdAt: Date;
  readonly lastUsedAt: Date | null;
  /** See `createGrantActor()` */
  readonly adminModeEnabledAt: Date | null;
  readonly disabledToolNames: string[];
}

/**
 * The grants of the MCP server. A grant has a refresh token from the
 * redemption of its authorization code
 * until its revocation or the expiry of its tokens. Thus the list does not show
 * a grant whose code the client did not redeem, for example after an abandoned
 * authorization.
 */
export const listOwnGrants = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<OwnGrant[]> => {
  const grants = await context.prisma.oAuthGrant.findMany({
    where: {
      ...getOwnMcpGrantWhere(context, actor),
      refreshTokens: { some: {} },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: MAXIMUM_GRANTS,
    select: {
      id: true,
      clientId: true,
      clientName: true,
      customName: true,
      redirectHost: true,
      userAgent: true,
      createdAt: true,
      lastUsedAt: true,
      adminModeEnabledAt: true,
      settings: {
        where: getSwitchedOffSettingsWhere(SettingFamily.McpTool),
        select: { key: true },
        orderBy: { key: "asc" },
      },
    },
  });

  return grants.map((grant) => ({
    id: grant.id,
    clientId: grant.clientId,
    clientHost: new URL(grant.clientId).host,
    clientName: grant.clientName,
    customName: grant.customName,
    redirectHost: grant.redirectHost,
    userAgent: grant.userAgent,
    createdAt: grant.createdAt,
    lastUsedAt: grant.lastUsedAt,
    adminModeEnabledAt: grant.adminModeEnabledAt,
    disabledToolNames: toSwitchedOffMembers(
      SettingFamily.McpTool,
      grant.settings,
    ),
  }));
};
