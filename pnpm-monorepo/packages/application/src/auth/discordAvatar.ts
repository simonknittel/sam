/** Discord marks the hash of an animated avatar with this prefix */
const ANIMATED_PREFIX = "a_";

const DEFAULT_AVATAR_COUNT = 6;

export const getDiscordAvatarFileName = (avatarHash: string) =>
  `${avatarHash}.${avatarHash.startsWith(ANIMATED_PREFIX) ? "gif" : "webp"}`;

/** The avatar of the account, or the default avatar that Discord shows */
export const getDiscordAccountAvatarUrl = (
  discordUserId: string,
  avatarHash: string | null,
) =>
  avatarHash
    ? `https://cdn.discordapp.com/avatars/${discordUserId}/${getDiscordAvatarFileName(avatarHash)}`
    : `https://cdn.discordapp.com/embed/avatars/${(Number.parseInt(discordUserId) >> 22) % DEFAULT_AVATAR_COUNT}.png`;
