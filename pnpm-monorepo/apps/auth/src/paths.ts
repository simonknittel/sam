export const AUTHORIZATION_PATH = "/authorize";

const INTERACTION_PATH = "/interaction";

export const getInteractionPath = (uid: string) => `${INTERACTION_PATH}/${uid}`;

export const FONT_PATH = "/roboto-mono.woff2";

/** The redirect URI in the settings of the Discord application */
export const DISCORD_CALLBACK_PATH = "/login/discord/callback";
