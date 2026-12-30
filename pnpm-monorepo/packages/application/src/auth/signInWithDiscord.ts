import { ACTIVE_CITIZEN_WHERE, AuditEventType } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import { linkCitizenOfSignedInUser } from "../spynet/citizenUserLink.js";
import { withSpan } from "../withSpan.js";
import { getDiscordAccountAvatarUrl } from "./discordAvatar.js";

const DISCORD_PROVIDER = "discord";

export enum DiscordSignInRefusal {
  UserBanned = "UserBanned",
  /** A Discord account that was made with a phone number */
  DiscordEmailMissing = "DiscordEmailMissing",
  DiscordUnavailable = "DiscordUnavailable",
  NotGuildMember = "NotGuildMember",
}

export enum DiscordSignInOutcome {
  Refused = "refused",
  /** The data of the user is up to date */
  KnownUser = "known_user",
  /** Nothing changed. The host decides if it makes a user. */
  UnknownUser = "unknown_user",
}

/** The Discord account that the person proved to own */
export interface DiscordSignInProfile {
  readonly id: string;
  readonly email: string | null;
  readonly avatarHash: string | null;
  /** Null when Discord gave no status */
  readonly twoFactorEnabled: boolean | null;
}

export interface DiscordGuildMember {
  /** The avatar that the member has only in the guild */
  readonly avatarUrl: string | null;
}

export interface SignInWithDiscordInput {
  readonly profile: DiscordSignInProfile;
  /**
   * Null when the account is not a member of the guild. Throws when Discord
   * gives no answer.
   */
  readonly readGuildMember: () => Promise<DiscordGuildMember | null>;
}

interface DiscordUserData {
  readonly email: string;
  readonly image: string;
  readonly discordTwoFactorEnabled: boolean | null;
}

export type DiscordSignIn =
  | {
      readonly outcome: DiscordSignInOutcome.Refused;
      readonly refusal: DiscordSignInRefusal;
    }
  | {
      readonly outcome: DiscordSignInOutcome.KnownUser;
      readonly userId: string;
    }
  | {
      readonly outcome: DiscordSignInOutcome.UnknownUser;
      readonly newUser: DiscordUserData & { readonly name: string | null };
    };

const refuse = (refusal: DiscordSignInRefusal): DiscordSignIn => ({
  outcome: DiscordSignInOutcome.Refused,
  refusal,
});

/**
 * The two-factor status belongs to the user, thus it also applies to the older
 * sessions. A session from before the two-factor authentication can belong to
 * a different person, for example after a phished password. Thus these
 * sessions end when a login confirms the two-factor authentication.
 */
const updateUser = async (
  { prisma, now }: ApplicationContext,
  user: {
    readonly id: string;
    readonly discordTwoFactorEnabled: boolean | null;
  },
  data: DiscordUserData,
) => {
  const endsOlderSessions =
    data.discordTwoFactorEnabled === true &&
    user.discordTwoFactorEnabled !== true;

  await prisma.$transaction([
    ...(endsOlderSessions
      ? [prisma.session.deleteMany({ where: { userId: user.id } })]
      : []),

    prisma.user.update({
      where: { id: user.id },
      data: { ...data, updatedAt: now() },
      select: { id: true },
    }),
  ]);
};

/** The columns of the citizen hold the latest confirmed Discord ID and handle */
const findNameOfNewUser = async (
  { prisma }: ApplicationContext,
  discordId: string,
) => {
  const citizen = await prisma.citizen.findFirst({
    where: { discordId, ...ACTIVE_CITIZEN_WHERE },
    select: { id: true, handle: true },
  });

  return citizen ? citizen.handle || citizen.id : null;
};

/**
 * The checks of each login with Discord, in the app and in the authentication
 * service. The caller has verified the Discord account. After it created the
 * session, it calls `recordDiscordSignIn()`.
 */
export const signInWithDiscord = (
  context: ApplicationContext,
  { profile, readGuildMember }: SignInWithDiscordInput,
): Promise<DiscordSignIn> =>
  withSpan(context, "signInWithDiscord", async () => {
    const { log, prisma } = context;

    log.info("Login attempt", {
      accountProvider: DISCORD_PROVIDER,
      accountProviderAccountId: profile.id,
      profileEmail: profile.email,
    });

    const account = await prisma.account.findUnique({
      where: {
        provider_providerAccountId: {
          provider: DISCORD_PROVIDER,
          providerAccountId: profile.id,
        },
      },
      select: {
        user: {
          select: { id: true, bannedAt: true, discordTwoFactorEnabled: true },
        },
      },
    });
    const user = account?.user ?? null;

    if (user?.bannedAt) {
      log.info("Banned user attempted to log in", { userId: user.id });

      await context.audit.create([
        {
          type: AuditEventType.USER_LOGIN_BLOCKED,
          data: { userId: user.id },
          createdById: user.id,
        },
      ]);

      return refuse(DiscordSignInRefusal.UserBanned);
    }

    if (!profile.email) {
      log.info("Discord account without an email address attempted to log in", {
        accountProviderAccountId: profile.id,
      });
      return refuse(DiscordSignInRefusal.DiscordEmailMissing);
    }

    let guildMember: DiscordGuildMember | null;
    try {
      guildMember = await readGuildMember();
    } catch (error) {
      log.warn("Failed to get the guild member from Discord", {
        accountProviderAccountId: profile.id,
        error,
      });
      return refuse(DiscordSignInRefusal.DiscordUnavailable);
    }

    if (!guildMember) {
      log.info("User not member of the Discord guild", {
        accountProviderAccountId: profile.id,
      });
      return refuse(DiscordSignInRefusal.NotGuildMember);
    }

    const data: DiscordUserData = {
      email: profile.email.toLocaleLowerCase(),
      image:
        guildMember.avatarUrl ??
        getDiscordAccountAvatarUrl(profile.id, profile.avatarHash),
      discordTwoFactorEnabled: profile.twoFactorEnabled,
    };

    if (!user)
      return {
        outcome: DiscordSignInOutcome.UnknownUser,
        newUser: {
          ...data,
          name: await findNameOfNewUser(context, profile.id),
        },
      };

    await updateUser(context, user, data);

    return { outcome: DiscordSignInOutcome.KnownUser, userId: user.id };
  });

export interface RecordDiscordSignInInput {
  readonly userId: string;
  readonly discordUserId: string;
}

/** Links the citizen of the Discord account, and writes the login to the system log */
export const recordDiscordSignIn = (
  context: ApplicationContext,
  { userId, discordUserId }: RecordDiscordSignInInput,
): Promise<void> =>
  withSpan(context, "recordDiscordSignIn", async () => {
    // A failed link does not stop the login, thus the system log must show it
    try {
      await linkCitizenOfSignedInUser(context, userId, discordUserId);
    } catch (error) {
      context.log.error("Failed to link the citizen of the signed-in user", {
        userId,
        error,
      });
    }

    const user = await context.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { email: true, name: true, discordTwoFactorEnabled: true },
    });

    await context.audit.create([
      {
        type: AuditEventType.USER_LOGIN_V3,
        data: {
          userId,
          userEmail: user.email,
          userName: user.name,
          discordTwoFactorEnabled: user.discordTwoFactorEnabled,
        },
        createdById: userId,
      },
    ]);
  });
