import {
  getDiscordAvatarFileName,
  type DiscordGuildMember,
  type DiscordSignInProfile,
} from "@sam-monorepo/application";
import * as z from "zod";

const REQUEST_TIMEOUT_MILLISECONDS = 5_000;

const guildMemberResponseSchema = z.object({
  avatar: z.string().nullable(),
});

/** The scope `identify` gives `mfa_enabled`, the scope `email` gives `email` */
const profileResponseSchema = z.object({
  id: z.string().min(1),
  email: z.string().nullish(),
  avatar: z.string().nullish(),
  mfa_enabled: z.boolean().optional(),
});

export interface DiscordUserClientOptions {
  /** With its path, for example `https://discord.com/api/v10` */
  readonly apiBaseUrl: string;
  readonly guildId: string;
}

/**
 * Reads the data of a person with the access token of their login. The bot of
 * the guild is a different client (see `createDiscordGateway()`).
 */
export interface DiscordUserClient {
  /** Throws when Discord does not give the profile */
  readonly readProfile: (accessToken: string) => Promise<DiscordSignInProfile>;
  /**
   * Null when the person is not a member of the guild. Throws for each other
   * failure, for example a rate limit or a timeout.
   */
  readonly readGuildMember: (person: {
    readonly accessToken: string;
    readonly discordUserId: string;
  }) => Promise<DiscordGuildMember | null>;
}

export const createDiscordUserClient = ({
  apiBaseUrl,
  guildId,
}: DiscordUserClientOptions): DiscordUserClient => {
  const request = (path: string, accessToken: string) =>
    fetch(`${apiBaseUrl}${path}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      // Next.js must not store the answer
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MILLISECONDS),
    });

  return {
    readProfile: async (accessToken) => {
      const response = await request("/users/@me", accessToken);
      if (!response.ok)
        throw new Error(`Discord answered with the status ${response.status}`);

      const profile = profileResponseSchema.parse(await response.json());

      return {
        id: profile.id,
        email: profile.email || null,
        avatarHash: profile.avatar ?? null,
        twoFactorEnabled: profile.mfa_enabled ?? null,
      };
    },

    readGuildMember: async ({ accessToken, discordUserId }) => {
      const response = await request(
        `/users/@me/guilds/${encodeURIComponent(guildId)}/member`,
        accessToken,
      );

      // Discord answers "Unknown Guild" when the person is not a member
      if (response.status === 404) return null;
      if (!response.ok)
        throw new Error(`Discord answered with the status ${response.status}`);

      const { avatar } = guildMemberResponseSchema.parse(await response.json());

      return {
        avatarUrl: avatar
          ? `https://cdn.discordapp.com/guilds/${guildId}/users/${discordUserId}/avatars/${getDiscordAvatarFileName(avatar)}`
          : null,
      };
    },
  };
};
