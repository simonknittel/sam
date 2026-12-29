import { UserRole } from "@sam-monorepo/database/browser";
import type { Prisma } from "@sam-monorepo/database/client";
import { ASSUMABLE_USER_WHERE } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import {
  getEffectiveRolesOfCitizen,
  type EffectiveRoles,
} from "./getEffectiveRolesOfCitizen.js";

export const SESSION_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  image: true,
  role: true,
  emailVerified: true,
  bannedAt: true,
  discordTwoFactorEnabled: true,
  accounts: {
    where: { provider: "discord" },
    select: { providerAccountId: true },
    take: 1,
  },
  citizen: {
    select: {
      id: true,
      handle: true,
      timezone: true,
      birthdayDay: true,
      birthdayMonth: true,
      welcomedAt: true,
    },
  },
} as const satisfies Prisma.UserSelect;

export type SessionUserRow = Prisma.UserGetPayload<{
  select: typeof SESSION_USER_SELECT;
}>;

export interface SessionIdentity {
  /** The user of the session, or the user that the admin assumes */
  readonly user: SessionUserRow;
  /** Null for a user without a citizen */
  readonly effectiveRoles: EffectiveRoles | null;
  /** The admin behind the session while they assume the user, else null */
  readonly assumedByAdminId: string | null;
  /**
   * The two-factor authentication of the person who logged in, not of an
   * assumed user
   */
  readonly discordTwoFactorEnabled: boolean | null;
}

interface SessionIdentityOptions {
  /** The user behind the session token */
  readonly sessionUser: SessionUserRow;
  /** The user that the request asks to assume */
  readonly assumedUserId: string | null;
}

/**
 * An admin can assume a different user. The identity then has the data of that
 * user only, thus everything behaves as if they were logged in, also the
 * creator of the audit events. It applies only when the user behind the
 * session has the admin role and the two-factor authentication of Discord.
 * Without it, the own session of the admin stops at the gate of the two-factor
 * authentication.
 */
const findAssumedUser = async (
  context: Pick<ApplicationContext, "prisma">,
  { sessionUser, assumedUserId }: SessionIdentityOptions,
): Promise<SessionUserRow | null> => {
  if (
    sessionUser.role !== UserRole.ADMIN ||
    sessionUser.discordTwoFactorEnabled !== true ||
    !assumedUserId ||
    assumedUserId === sessionUser.id
  )
    return null;

  // An error would break every request of the admin until the end of the
  // assumption, thus a user that nobody can assume is ignored
  return context.prisma.user.findFirst({
    where: { id: assumedUserId, ...ASSUMABLE_USER_WHERE },
    select: SESSION_USER_SELECT,
  });
};

/**
 * Who a request with a session acts as. The session of the app and
 * `authenticateSession()` use it, thus both give the same user and the same
 * permissions.
 */
export const resolveSessionIdentity = async (
  context: Pick<ApplicationContext, "prisma">,
  options: SessionIdentityOptions,
): Promise<SessionIdentity> => {
  const { sessionUser } = options;
  const assumedUser = await findAssumedUser(context, options);
  const user = assumedUser ?? sessionUser;

  return {
    user,
    effectiveRoles: user.citizen
      ? await getEffectiveRolesOfCitizen(context.prisma, user.citizen.id)
      : null,
    assumedByAdminId: assumedUser ? sessionUser.id : null,
    discordTwoFactorEnabled: sessionUser.discordTwoFactorEnabled,
  };
};
