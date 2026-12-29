export const AUTHORIZATION_PATH = "/authorize";

/** The public signing keys */
export const KEY_SET_PATH = "/.well-known/jwks.json";

const INTERACTION_PATH = "/interaction";

export const getInteractionPath = (uid: string) => `${INTERACTION_PATH}/${uid}`;

export const FONT_PATH = "/roboto-mono.woff2";

/** The redirect URI in the settings of the Discord application */
export const DISCORD_CALLBACK_PATH = "/login/discord/callback";
