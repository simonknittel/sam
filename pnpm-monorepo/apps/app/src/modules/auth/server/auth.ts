import { env } from "@/env";
import {
  getAfterResponseApplicationContext,
  getApplicationContext,
} from "@/modules/application/getApplicationContext";
import { AuditEventType } from "@/modules/audit/utils/AuditEventTypes";
import {
  DEVELOPMENT_SESSION_TOKEN_COOKIE,
  SESSION_TOKEN_COOKIE_NAMES,
} from "@/modules/auth/utils/sessionTokenCookie";
import { getDiscordAvatar } from "@/modules/discord/utils/getDiscordAvatar";
import { getDiscordTwoFactorEnabled } from "@/modules/discord/utils/getDiscordTwoFactorEnabled";
import { getGuildMember } from "@/modules/discord/utils/getGuildMember";
import type { GuildMember } from "@/modules/discord/utils/schemas";
import { log } from "@/modules/logging";
import { PrismaAdapter } from "@auth/prisma-adapter";
import {
  hasBirthdayTodaySafely,
  linkCitizenOfSignedInUser,
  sendDueFleetUpdateReminder,
  sendEmailConfirmation,
  triggerNotificationsAfterSave,
} from "@sam-monorepo/application";
import { prisma } from "@sam-monorepo/database";
import {
  UserRole,
  type Citizen,
  type User as DatabaseUser,
} from "@sam-monorepo/database/client";
import {
  ACTIVE_CITIZEN_WHERE,
  ASSUMABLE_USER_WHERE,
  comparePermissionSets,
  getLocalDateKey,
  isMissingTwoFactorAuthentication,
  NotificationKind,
  ORGANIZATION_TIMEZONE,
  USER_AGENT_MAXIMUM_LENGTH,
  type PermissionSet,
} from "@sam-monorepo/domain";
import {
  getServerSession,
  type CallbacksOptions,
  type DefaultSession,
  type NextAuthOptions,
  type Session,
} from "next-auth";
import type { AdapterSession, AdapterUser } from "next-auth/adapters";
import DiscordProvider, {
  type DiscordProfile,
} from "next-auth/providers/discord";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { ASSUME_USER_COOKIE } from "../utils/adminCookies";
import { getLoginErrorPath, LoginError } from "../utils/loginError";
import { getEffectiveRoles, type EffectiveRoles } from "./getEffectiveRoles";

declare module "next-auth" {
  interface Session extends DefaultSession {
    user: {
      id: string;
      role: UserRole | null;
      emailVerified: Date | null;
    } & DefaultSession["user"];
    /** NULL only for a user without a Discord account */
    discordId: string | null;
    /**
     * The two-factor authentication of the Discord account behind the
     * session token, not of an assumed user: the person who logged in.
     */
    discordTwoFactorEnabled: boolean | null;
    givenPermissionSets: PermissionSet[];
    /**
     * Kept deliberately minimal: the session is serialized into the payload
     * of every page, so it carries only what its consumers read — the
     * citizen id, the handle (embed tokens, the greeting of the dashboard,
     * the Log Analyzer), the raw role assignments (the level progress and
     * the assigned roles of the career flows) and the effective roles (the
     * actor of the use cases, see `toActor()`).
     * Permission and role decisions use `givenPermissionSets` and
     * `roleIds`, never these assignments: they ignore inheritance and the
     * level gate.
     */
    entity:
      | (Pick<Citizen, "id" | "handle"> & {
          /**
           * Whether the citizen has their birthday today, in their own time
           * zone. Only this answer travels; the day and the month of the
           * birthday stay on the server. Both account avatars and the
           * greeting of the dashboard read it, thus it belongs on the session
           * and not into a query of its own.
           */
          hasBirthdayToday: boolean;
          roleAssignments: EffectiveRoles["roleAssignments"];
          /**
           * `EffectiveRoles.roleIds` as a list, because the session is JSON.
           * Thus a request loads the roles once: a route handler and a
           * server action have no cache of the request.
           */
          roleIds: string[];
        })
      | null;
    /**
     * The admin behind the session token while they assume this user, else null
     */
    assumedByAdminId: string | null;
  }

  interface User {
    role?: UserRole | null;
    lastSeenAt?: Date;
    discordTwoFactorEnabled?: boolean | null;
  }
}

const adapter = PrismaAdapter(prisma);

export const SESSION_MAX_AGE = 60 * 60 * 24 * 31; // 31 days, in seconds

/**
 * Replaces the adapter's own `createSession`, which writes only the fields
 * NextAuth knows about.
 */
export const createSession = async (
  session: AdapterSession,
): Promise<AdapterSession> => {
  const userAgent = (await headers()).get("user-agent");

  return prisma.session.create({
    data: {
      ...session,
      createdAt: new Date(),
      userAgent: userAgent?.slice(0, USER_AGENT_MAXIMUM_LENGTH) ?? null,
    },
  });
};

/**
 * Admins can assume another user via the `assume_user` cookie (set by the
 * admin toolbar). The session is then built entirely from the assumed user,
 * so the whole app behaves as if they were logged in — including audit
 * attribution of mutations. The cookie is only honored when the user behind
 * the session token actually has the admin role and the two-factor
 * authentication of Discord. Without it, the own session of the admin stops
 * at the gate of the two-factor authentication.
 */
const getAssumedUser = async (
  sessionUser: AdapterUser,
): Promise<DatabaseUser | null> => {
  if (
    sessionUser.role !== UserRole.ADMIN ||
    sessionUser.discordTwoFactorEnabled !== true
  )
    return null;

  const assumedUserId = (await cookies()).get(ASSUME_USER_COOKIE)?.value;
  if (!assumedUserId || assumedUserId === sessionUser.id) return null;

  // A session that fails to resolve would break every request of the admin
  // until the cookie expires, thus an unassumable user is ignored.
  return prisma.user.findFirst({
    where: {
      id: assumedUserId,
      ...ASSUMABLE_USER_WHERE,
    },
  });
};

/**
 * Whether the request carries the token of a valid session. During a
 * session, NextAuth links a Discord account without a user to the user of
 * the session, and the citizen of that account then moves to this user. A
 * user has one Discord account, thus the sign-in refuses such a link: else a
 * user with the two-factor authentication could take the permissions of a
 * different account without it.
 */
const hasSessionOfRequest = async () => {
  const cookieStore = await cookies();
  const sessionTokens = SESSION_TOKEN_COOKIE_NAMES.flatMap((name) => {
    const value = cookieStore.get(name)?.value;
    return value ? [value] : [];
  });
  if (sessionTokens.length === 0) return false;

  const sessionCount = await prisma.session.count({
    where: {
      sessionToken: { in: sessionTokens },
      expires: { gt: new Date() },
    },
  });
  return sessionCount > 0;
};

/**
 * Welcomes a citizen on their first request with access to the app. The
 * welcome is a notification and, on the same local day, the welcome banner
 * of the dashboard.
 *
 * Each citizen gets one welcome. Only the request that sets `welcomedAt`
 * continues, thus parallel requests of the same first visit send one
 * welcome. The marker comes first, because the banner of the same request
 * reads it. The notification and the audit event follow after the response.
 * If a failure occurs after the marker is set, the citizen gets no
 * notification. This is better than two welcomes.
 */
const welcomeCitizen = async (
  citizenId: Citizen["id"],
  userId: DatabaseUser["id"],
) => {
  try {
    const { count } = await prisma.citizen.updateMany({
      where: { id: citizenId, welcomedAt: null },
      data: { welcomedAt: new Date() },
    });
    if (count !== 1) return;

    const isTriggered = await triggerNotificationsAfterSave(
      getApplicationContext(),
      [{ type: NotificationKind.Welcome, payload: { citizenId } }],
    );
    if (!isTriggered) return;

    await getApplicationContext().audit.create([
      {
        type: AuditEventType.CITIZEN_WELCOMED,
        data: { citizenId },
        createdById: userId,
      },
    ]);
  } catch (error) {
    log.error("Failed to welcome the citizen", { citizenId, userId, error });
  }
};

/**
 * Moves `lastSeenAt` of the user to now on their first request of the day.
 * The citizen of the user then also gets the reminder to check their ships,
 * when it is due (see `sendDueFleetUpdateReminder()`).
 *
 * Only the request that moves `lastSeenAt` from the value of its session
 * continues, thus parallel requests of the same visit write one audit event
 * and send one reminder. The caller runs it after the response, thus the
 * first page of the day does not wait for the writes.
 */
const recordFirstVisitOfTheDay = async (
  user: AdapterUser,
  citizenId: Citizen["id"] | null,
) => {
  try {
    const previousLastSeenAt = user.lastSeenAt ?? null;

    const { count } = await prisma.user.updateMany({
      where: { id: user.id, lastSeenAt: previousLastSeenAt },
      data: { lastSeenAt: new Date() },
    });
    if (count !== 1) return;

    await getApplicationContext().audit.create([
      {
        type: AuditEventType.USER_FIRST_VISIT_OF_THE_DAY_V2,
        data: {
          userId: user.id,
          userEmail: user.email,
          userName: user.name,
        },
        createdById: user.id,
      },
    ]);

    if (!citizenId) return;

    await sendDueFleetUpdateReminder(getAfterResponseApplicationContext(), {
      citizenId,
    });
  } catch (error) {
    log.warn("Failed to update user's lastSeenAt", {
      userId: user.id,
      error,
    });
  }
};

const signInWithDiscord = async ({
  user,
  account,
  profile,
}: Parameters<CallbacksOptions["signIn"]>[0]) => {
  if (!profile) throw new Error("Missing profile");

  /**
   * NextAuth calls this callback before it creates a new user, and it does not
   * tell whether the user exists.
   */

  log.info("Login attempt", {
    accountProvider: account?.provider,
    accountProviderAccountId: account?.providerAccountId,
    profileEmail: profile.email,
  });

  const existingUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, bannedAt: true, discordTwoFactorEnabled: true },
  });

  if (!account) throw new Error("account is missing");
  if (!account.access_token) throw new Error("account.access_token is missing");

  if (existingUser?.bannedAt) {
    log.info("Banned user attempted to log in", {
      userId: user.id,
    });

    await getApplicationContext().audit.create([
      {
        type: AuditEventType.USER_LOGIN_BLOCKED,
        data: {
          userId: user.id,
        },
        createdById: user.id,
      },
    ]);

    return getLoginErrorPath(LoginError.UserBanned);
  }

  if (!existingUser && (await hasSessionOfRequest())) {
    log.info("Refused the link of a different Discord account", {
      accountProviderAccountId: account.providerAccountId,
    });
    return false;
  }

  // A Discord account that was made with a phone number has no email address
  if (!profile.email) {
    log.info("Discord account without an email address attempted to log in", {
      accountProviderAccountId: account.providerAccountId,
    });
    return getLoginErrorPath(LoginError.DiscordEmailMissing);
  }

  let guildMember: GuildMember | null;
  try {
    guildMember = await getGuildMember(account.access_token);
  } catch (error) {
    log.warn("Failed to get the guild member from Discord", {
      userId: user.id,
      error,
    });
    return getLoginErrorPath(LoginError.DiscordUnavailable);
  }

  if (!guildMember) {
    log.info("User not member of the Discord guild", {
      userId: user.id,
    });
    return getLoginErrorPath(LoginError.NotGuildMember);
  }

  const email = profile.email.toLocaleLowerCase();
  const avatar = getDiscordAvatar(profile as DiscordProfile, guildMember);
  const discordTwoFactorEnabled = getDiscordTwoFactorEnabled(profile);

  if (existingUser) {
    /**
     * The status belongs to the user, thus it also applies to the older
     * sessions. A session from before the two-factor authentication can
     * belong to a different person, for example after a phished
     * password. Thus these sessions end when a login confirms the
     * two-factor authentication. NextAuth then creates a new session for
     * this login, because the session of the cookie is gone.
     */
    const endsOlderSessions =
      discordTwoFactorEnabled === true &&
      existingUser.discordTwoFactorEnabled !== true;

    await prisma.$transaction([
      ...(endsOlderSessions
        ? [prisma.session.deleteMany({ where: { userId: user.id } })]
        : []),

      prisma.account.update({
        where: {
          provider_providerAccountId: {
            provider: account.provider,
            providerAccountId: account.providerAccountId,
          },
        },
        data: {
          refresh_token: account.refresh_token,
          access_token: account.access_token,
          expires_at: account.expires_at,
          scope: account.scope,
          updatedAt: new Date(),
        },
      }),

      prisma.user.update({
        where: {
          id: user.id,
        },
        data: {
          email,
          image: avatar,
          discordTwoFactorEnabled,
          updatedAt: new Date(),
        },
      }),
    ]);

    return true;
  }

  user.email = email;
  user.image = avatar;
  user.discordTwoFactorEnabled = discordTwoFactorEnabled;
  user.name = null;

  if (!("id" in profile) || !profile.id)
    throw new Error("profile.id is missing");

  /** The columns hold the latest confirmed Discord ID and handle */
  const citizen = await prisma.citizen.findFirst({
    where: { discordId: profile.id, ...ACTIVE_CITIZEN_WHERE },
    select: { id: true, handle: true },
  });

  if (citizen) user.name = citizen.handle || citizen.id;

  return true;
};

export const authOptions: NextAuthOptions = {
  callbacks: {
    session: async ({ session, user }) => {
      const assumedUser = await getAssumedUser(user);
      const effectiveUser = assumedUser ?? user;

      const { accounts, citizen } = await prisma.user.findUniqueOrThrow({
        where: {
          id: effectiveUser.id,
        },
        select: {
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
        },
      });

      let givenPermissionSets: PermissionSet[] = [];
      let entity: Session["entity"] = null;
      if (citizen) {
        const effectiveRoles = await getEffectiveRoles(citizen.id);

        givenPermissionSets = effectiveRoles.permissionSets;
        entity = {
          id: citizen.id,
          handle: citizen.handle,
          hasBirthdayToday: hasBirthdayTodaySafely(
            { log },
            citizen,
            new Date(),
          ),
          roleAssignments: effectiveRoles.roleAssignments,
          roleIds: [...effectiveRoles.roleIds],
        };
      }

      // Not while assuming another user: their presence data must stay correct
      if (
        !assumedUser &&
        (!user.lastSeenAt ||
          getLocalDateKey(user.lastSeenAt, ORGANIZATION_TIMEZONE) !==
            getLocalDateKey(new Date(), ORGANIZATION_TIMEZONE))
      )
        after(() => recordFirstVisitOfTheDay(user, citizen?.id ?? null));

      // The welcome follows the roles of the citizen and not the admin mode,
      // because the notification goes only to citizens with `login;manage`
      // through their roles. An assumed session must not use up the welcome
      // of the assumed user. The dashboard requires a confirmed email and
      // the two-factor authentication that some permissions require (see
      // `requireAuthenticationPage()`), thus the welcome waits for them.
      if (
        citizen &&
        !citizen.welcomedAt &&
        !assumedUser &&
        user.emailVerified &&
        comparePermissionSets(
          { resource: "login", operation: "manage" },
          givenPermissionSets,
        ) &&
        !isMissingTwoFactorAuthentication({
          userRole: user.role ?? null,
          permissionSets: givenPermissionSets,
          discordTwoFactorEnabled: user.discordTwoFactorEnabled ?? null,
        })
      )
        await welcomeCitizen(citizen.id, user.id);

      return {
        ...session,
        user: {
          ...session.user,
          id: effectiveUser.id,
          name: effectiveUser.name,
          email: effectiveUser.email,
          image: effectiveUser.image,
          role: effectiveUser.role ?? null,
          emailVerified: effectiveUser.emailVerified,
        },
        discordId: accounts[0]?.providerAccountId ?? null,
        discordTwoFactorEnabled: user.discordTwoFactorEnabled ?? null,
        givenPermissionSets,
        entity,
        assumedByAdminId: assumedUser ? user.id : null,
      };
    },

    signIn: async (parameters) => {
      try {
        return await signInWithDiscord(parameters);
      } catch (error) {
        // Else next-auth puts the message of the error into the URL
        log.error("Failed to sign in", { error });
        return getLoginErrorPath(LoginError.LoginFailed);
      }
    },
  },

  adapter: {
    ...adapter,
    createUser: async (user: AdapterUser) => {
      const createdUser = await adapter.createUser!(user);

      // Guards the sign-in against a programming error: the helper never throws
      try {
        await sendEmailConfirmation(getApplicationContext(), {
          userId: createdUser.id,
          email: user.email,
        });
      } catch (error) {
        log.error("Failed to request email confirmation for created user", {
          userId: createdUser.id,
          error,
        });
      }

      return createdUser;
    },

    createSession,
  },

  providers: [
    DiscordProvider({
      clientId: env.DISCORD_CLIENT_ID,
      clientSecret: env.DISCORD_CLIENT_SECRET,
      authorization:
        "https://discord.com/api/oauth2/authorize?scope=identify+email+guilds.members.read",
      // Discord sends the `iss` parameter in the callback (RFC 9207). openid-client rejects the callback if the provider has no issuer.
      issuer: "https://discord.com",
    }),
  ],

  pages: {
    error: "/",
    // next-auth shows the errors of the OAuth flow on its sign-in page
    signIn: "/",
    newUser: "/email-confirmation?new-user=true",
  },

  session: {
    maxAge: SESSION_MAX_AGE,
    // Larger than `maxAge`, so that the session expires and forces a new
    // authentication with the identity provider
    updateAge: SESSION_MAX_AGE * 2,
  },

  cookies: DEVELOPMENT_SESSION_TOKEN_COOKIE
    ? { sessionToken: DEVELOPMENT_SESSION_TOKEN_COOKIE }
    : undefined,

  /**
   * Else next-auth writes its errors only to the console. Only the code and
   * the error go to the log, because some metadata contains the Discord
   * profile.
   */
  logger: {
    error: (code, metadata) => {
      log.error("NextAuth error", {
        code,
        error: metadata instanceof Error ? metadata : metadata.error,
      });
    },
    warn: (code) => {
      log.warn("NextAuth warning", { code });
    },
  },

  events: {
    signIn: async (message) => {
      /**
       * A failed link does not stop the sign-in, because next-auth catches
       * the errors of the events. The system log must show the login also
       * then.
       */
      if (message.account?.provider === "discord") {
        try {
          await linkCitizenOfSignedInUser(
            { prisma },
            message.user.id,
            message.account.providerAccountId,
          );
        } catch (error) {
          log.error("Failed to link the citizen of the signed-in user", {
            userId: message.user.id,
            error,
          });
        }
      }

      await getApplicationContext().audit.create([
        {
          type: AuditEventType.USER_LOGIN_V3,
          data: {
            userId: message.user.id,
            userEmail: message.user.email,
            userName: message.user.name,
            /**
             * The profile of this event comes from `profile()` of the
             * provider and does not have `mfa_enabled`. The user comes from
             * the database after the sign-in callback, thus it has the
             * status of this login.
             */
            discordTwoFactorEnabled:
              message.user.discordTwoFactorEnabled ?? null,
          },
          createdById: message.user.id,
        },
      ]);
    },

    signOut: async (message) => {
      /**
       * `id` and `userId` exist on the session here, but the types of NextAuth
       * do not have them.
       */
      const session = message.session as unknown as {
        id: string;
        userId: string;
      };

      await getApplicationContext().audit.create([
        {
          type: AuditEventType.USER_LOGOUT,
          data: {
            sessionId: session.id,
            userId: session.userId,
          },
          createdById: session.userId,
        },
      ]);
    },
  },
};

export const getServerAuthSession = () => getServerSession(authOptions);
