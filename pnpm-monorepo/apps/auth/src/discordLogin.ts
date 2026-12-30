import * as client from "openid-client";
import * as z from "zod";
import type { AuthEnvironment } from "./env.js";
import { DISCORD_CALLBACK_PATH } from "./paths.js";

const REQUEST_TIMEOUT_IN_SECONDS = 5;

/** The browser keeps it in a signed cookie until Discord sends it back */
export const discordLoginSchema = z.object({
  /** The interaction that started the login */
  interactionUid: z.string().min(1),
  state: z.string().min(1),
  codeVerifier: z.string().min(1),
});

export type PendingDiscordLogin = z.infer<typeof discordLoginSchema>;

export interface DiscordLogin {
  readonly start: (interactionUid: string) => Promise<{
    readonly url: URL;
    readonly pendingLogin: PendingDiscordLogin;
  }>;
  /**
   * @param query The query of the callback
   * @returns The access token of the person. Never store it.
   * @throws Error when Discord or the callback does not agree with the login
   */
  readonly finish: (
    query: string,
    pendingLogin: PendingDiscordLogin,
  ) => Promise<string>;
}

export const createDiscordLogin = (
  environment: Pick<
    AuthEnvironment,
    | "AUTH_PUBLIC_URL"
    | "DISCORD_API_BASE_URL"
    | "DISCORD_AUTHORIZATION_URL"
    | "DISCORD_CLIENT_ID"
    | "DISCORD_CLIENT_SECRET"
  >,
): DiscordLogin => {
  const tokenEndpoint = `${environment.DISCORD_API_BASE_URL}/oauth2/token`;
  const redirectUri = new URL(
    DISCORD_CALLBACK_PATH,
    environment.AUTH_PUBLIC_URL,
  );
  const configuration = new client.Configuration(
    {
      issuer: "https://discord.com",
      authorization_endpoint: environment.DISCORD_AUTHORIZATION_URL,
      token_endpoint: tokenEndpoint,
    },
    environment.DISCORD_CLIENT_ID,
    undefined,
    client.ClientSecretPost(environment.DISCORD_CLIENT_SECRET),
  );
  configuration.timeout = REQUEST_TIMEOUT_IN_SECONDS;
  // The fake Discord of the local stack and of the tests
  if (tokenEndpoint.startsWith("http:"))
    client.allowInsecureRequests(configuration);

  return {
    start: async (interactionUid) => {
      const state = client.randomState();
      const codeVerifier = client.randomPKCECodeVerifier();

      return {
        url: client.buildAuthorizationUrl(configuration, {
          redirect_uri: redirectUri.href,
          scope: "identify email guilds.members.read",
          state,
          code_challenge: await client.calculatePKCECodeChallenge(codeVerifier),
          code_challenge_method: "S256",
          // Discord asks at each login. Without its page, the next login after a
          // logout would use the same Discord account without a question.
          prompt: "consent",
        }),
        pendingLogin: { interactionUid, state, codeVerifier },
      };
    },

    finish: async (query, { state, codeVerifier }) => {
      const callbackUrl = new URL(redirectUri);
      callbackUrl.search = query;
      const { access_token: accessToken } = await client.authorizationCodeGrant(
        configuration,
        callbackUrl,
        { expectedState: state, pkceCodeVerifier: codeVerifier },
      );

      return accessToken;
    },
  };
};
