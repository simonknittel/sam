import { createActor, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import {
  resolveSessionIdentity,
  SESSION_USER_SELECT,
} from "./sessionIdentity.js";

/** A real session token is much shorter; the limit only bounds the input */
const MAXIMUM_SESSION_TOKEN_LENGTH = 256;

export interface SessionCredentials {
  readonly sessionToken: string;
  /** The admin enabled admin mode. It applies only to an admin. */
  readonly adminMode: boolean;
  /** The user that the admin assumes. It applies only to an admin. */
  readonly assumedUserId: string | null;
}

/**
 * The actor of a host that gets the session token of the app. The token is a
 * secret: it never goes into a log or into an error. The caller checks the
 * clearance (`requireClearance()`).
 *
 * @returns null when the session does not exist or is expired, and when the
 * user is banned
 */
export const authenticateSession = (
  context: ApplicationContext,
  { sessionToken, adminMode, assumedUserId }: SessionCredentials,
): Promise<Actor | null> =>
  withSpan(context, "authenticateSession", async () => {
    if (!sessionToken || sessionToken.length > MAXIMUM_SESSION_TOKEN_LENGTH)
      return null;

    const session = await context.prisma.session.findUnique({
      where: { sessionToken },
      select: { expires: true, user: { select: SESSION_USER_SELECT } },
    });
    if (!session || session.expires <= context.now() || session.user.bannedAt)
      return null;

    const { user, effectiveRoles, assumedByAdminId, discordTwoFactorEnabled } =
      await resolveSessionIdentity(context, {
        sessionUser: session.user,
        assumedUserId,
      });

    return createActor({
      userId: user.id,
      userRole: user.role,
      emailConfirmedAt: user.emailVerified,
      citizen: user.citizen && {
        id: user.citizen.id,
        handle: user.citizen.handle,
      },
      roleIds: effectiveRoles?.roleIds ?? new Set(),
      discordUserId: user.accounts[0]?.providerAccountId ?? null,
      discordTwoFactorEnabled,
      permissionSets: effectiveRoles?.permissionSets ?? [],
      // While an admin assumes a user, the permissions of that user apply,
      // also when the assumed user is an admin
      adminMode: adminMode && assumedByAdminId === null,
      assumedByAdminId,
    });
  });
