/** The time to log in with Discord and to answer the consent */
export const INTERACTION_LIFETIME_IN_SECONDS = 30 * 60;

/**
 * The prefix `__Host-` stops the other hosts of the domain from setting the
 * cookie. Browsers accept it only with `Secure`, thus not for `http`. The
 * library limits the path of the cookie `resume`, which `__Host-` forbids.
 */
export const createCookieNames = (isSecure: boolean) => ({
  session: isSecure ? "__Host-session" : "session",
  interaction: isSecure ? "__Host-interaction" : "interaction",
  resume: isSecure ? "__Secure-resume" : "resume",
  discordLogin: isSecure ? "__Host-discord-login" : "discord-login",
});

export type CookieNames = ReturnType<typeof createCookieNames>;

/** `Lax`: Discord sends the browser back to the service */
export const createCookieOptions = (isSecure: boolean) =>
  ({
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure,
    signed: true,
    path: "/",
  }) as const;

export type CookieOptions = ReturnType<typeof createCookieOptions>;

/** The header `Cookie` without the session */
export const removeSessionCookie = (
  header: string,
  { session }: Pick<CookieNames, "session">,
) =>
  header
    .split(";")
    .filter((cookie) => {
      const name = cookie.split("=")[0]?.trim();

      return name !== session && name !== `${session}.sig`;
    })
    .join(";");
