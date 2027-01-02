import type { Prisma } from "@sam-monorepo/database/client";
import { DESKTOP_COMPANION_CLIENT_ID } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";

/**
 * The grants of the app KI-Agenten: the grants of the MCP server of the actor
 * that are not revoked. The sharing popover has the grants of the desktop
 * companion (see `listOwnDesktopCompanionSignIns()`).
 */
export const getOwnMcpGrantWhere = (actor: Pick<Actor, "userId">) =>
  ({
    userId: actor.userId,
    revokedAt: null,
    clientId: { not: DESKTOP_COMPANION_CLIENT_ID },
  }) satisfies Prisma.OAuthGrantWhereInput;
