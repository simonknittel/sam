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
import { log } from "@/modules/logging";
import { PrismaAdapter } from "@auth/prisma-adapter";
import {
  DiscordSignInOutcome,
  hasBirthdayTodaySafely,
  recordDiscordSignIn,
  resolveSessionIdentity,
  sendDueFleetUpdateReminder,
  sendEmailConfirmation,
  SESSION_USER_SELECT,
  signInWithDiscord,
  triggerNotificationsAfterSave,
  type EffectiveRoles,
} from "@sam-monorepo/application";
import { prisma } from "@sam-monorepo/database";
import {
  type Citizen,
  type User as DatabaseUser,
  type UserRole,
} from "@sam-monorepo/database/client";
import {
  comparePermissionSets,
  getLocalDateKey,
  isMissingTwoFactorAuthentication,
  NotificationKind,
  ORGANIZATION_TIMEZONE,
  USER_AGENT_MAXIMUM_LENGTH,
  type PermissionSet,
} from "@sam-monorepo/domain";
import { createDiscordUserClient } from "@sam-monorepo/infrastructure";
import {
  getServerSession,
  type CallbacksOptions,
  type DefaultSession,
  type NextAuthOptions,
  type Session,
} from "next-auth";
import type {
  AdapterAccount,
  AdapterSession,
  AdapterUser,
} from "next-auth/adapters";
import DiscordProvider, {
  type DiscordProfile,
} from "next-auth/providers/discord";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { ASSUME_USER_COOKIE } from "../utils/adminCookies";
import { getLoginErrorPath, LoginError } from "../utils/loginError";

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

    await triggerNotificationsAfterSave(getApplicationContext(), [
      { type: NotificationKind.Welcome, payload: { citizenId } },
    ]);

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

const discordUserClient = createDiscordUserClient({
  apiBaseUrl: env.DISCORD_API_BASE_URL,
  guildId: env.DISCORD_GUILD_ID,
});

const signIn = async ({
  user,
  account,
  profile,
}: Parameters<CallbacksOptions["signIn"]>[0]) => {
  if (!account?.access_token)
    throw new Error("The access token of Discord is missing");

  const { access_token: accessToken, providerAccountId: discordUserId } =
    account;
  const discordProfile = profile as DiscordProfile;
  const result = await signInWithDiscord(getApplicationContext(), {
    profile: {
      id: discordUserId,
      email: discordProfile.email || null,
      avatarHash: discordProfile.avatar,
      // The scope `identify` gives the value. The type is only an assumption.
      twoFactorEnabled:
        typeof discordProfile.mfa_enabled === "boolean"
          ? discordProfile.mfa_enabled
          : null,
    },
    readGuildMember: () =>
      discordUserClient.readGuildMember({ accessToken, discordUserId }),
  });

  switch (result.outcome) {
    case DiscordSignInOutcome.Refused:
      return getLoginErrorPath(LoginError[result.refusal]);

    // NextAuth creates a new session when the session of the cookie is gone
    case DiscordSignInOutcome.KnownUser:
      return true;

    case DiscordSignInOutcome.UnknownUser: {
      if (await hasSessionOfRequest()) {
        log.info("Refused the link of a different Discord account", {
          accountProviderAccountId: discordUserId,
        });
        return false;
      }

      // NextAuth calls this callback before it creates the user from `user`
      const { newUser } = result;
      user.email = newUser.email;
      user.image = newUser.image;
      user.discordTwoFactorEnabled = newUser.discordTwoFactorEnabled;
      user.name = newUser.name;
      return true;
    }

    default:
      throw new Error(`Unknown sign-in: ${result satisfies never}`);
  }
};

export const authOptions: NextAuthOptions = {
  callbacks: {
    session: async ({ session, user }) => {
      const {
        user: effectiveUser,
        effectiveRoles,
        assumedByAdminId,
        discordTwoFactorEnabled,
      } = await resolveSessionIdentity(
        { prisma },
        {
          sessionUser: await prisma.user.findUniqueOrThrow({
            where: { id: user.id },
            select: SESSION_USER_SELECT,
          }),
          // Set by the admin toolbar
          assumedUserId:
            (await cookies()).get(ASSUME_USER_COOKIE)?.value ?? null,
        },
      );
      const { citizen } = effectiveUser;

      const givenPermissionSets = effectiveRoles?.permissionSets ?? [];
      const entity: Session["entity"] =
        citizen && effectiveRoles
          ? {
              id: citizen.id,
              handle: citizen.handle,
              hasBirthdayToday: hasBirthdayTodaySafely(
                { log },
                citizen,
                new Date(),
              ),
              roleAssignments: effectiveRoles.roleAssignments,
              roleIds: [...effectiveRoles.roleIds],
            }
          : null;

      // Not while assuming another user: their presence data must stay correct
      if (
        !assumedByAdminId &&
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
        !assumedByAdminId &&
        user.emailVerified &&
        comparePermissionSets(
          { resource: "login", operation: "manage" },
          givenPermissionSets,
        ) &&
        !isMissingTwoFactorAuthentication({
          userRole: user.role ?? null,
          permissionSets: givenPermissionSets,
          discordTwoFactorEnabled,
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
          role: effectiveUser.role,
          emailVerified: effectiveUser.emailVerified,
        },
        discordId: effectiveUser.accounts[0]?.providerAccountId ?? null,
        discordTwoFactorEnabled,
        givenPermissionSets,
        entity,
        assumedByAdminId,
      };
    },

    signIn: async (parameters) => {
      try {
        return await signIn(parameters);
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

    // The adapter would also store the tokens of Discord
    linkAccount: async ({
      userId,
      type,
      provider,
      providerAccountId,
    }: AdapterAccount) => {
      await prisma.account.create({
        data: { userId, type, provider, providerAccountId },
        select: { id: true },
      });
    },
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
    signIn: async ({ user, account }) => {
      if (!account) throw new Error("The Discord account is missing");

      await recordDiscordSignIn(getApplicationContext(), {
        userId: user.id,
        discordUserId: account.providerAccountId,
      });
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
