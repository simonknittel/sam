import {
  getDiscordAvatarFileName,
  type DiscordGuildMember,
} from "@sam-monorepo/application";
import * as z from "zod";

const REQUEST_TIMEOUT_MILLISECONDS = 5_000;

const guildMemberResponseSchema = z.object({
  avatar: z.string().nullable(),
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
}: DiscordUserClientOptions): DiscordUserClient => ({
  readGuildMember: async ({ accessToken, discordUserId }) => {
    const response = await fetch(
      `${apiBaseUrl}/users/@me/guilds/${encodeURIComponent(guildId)}/member`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        // Next.js must not store the answer
        cache: "no-store",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MILLISECONDS),
      },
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
});
