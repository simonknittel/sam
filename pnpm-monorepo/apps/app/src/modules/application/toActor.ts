import { isAdminModeActive } from "@/modules/auth/utils/isAdminModeActive";
import { createActor, type Actor } from "@sam-monorepo/application";
import type { Session } from "next-auth";

/**
 * The session already holds the citizen, the Discord id, the effective roles
 * and the permissions of an assumed user, and `isAdminModeActive()` reads the
 * cookie of the admin toolbar. Thus the actor needs no query.
 */
export const toActor = async (session: Session): Promise<Actor> =>
  createActor({
    userId: session.user.id,
    userRole: session.user.role,
    emailConfirmedAt: session.user.emailVerified,
    citizen: session.entity
      ? { id: session.entity.id, handle: session.entity.handle }
      : null,
    roleIds: new Set(session.entity?.roleIds),
    discordUserId: session.discordId,
    discordTwoFactorEnabled: session.discordTwoFactorEnabled,
    permissionSets: session.givenPermissionSets,
    adminMode: await isAdminModeActive(session),
    assumedByAdminId: session.assumedByAdminId,
  });
