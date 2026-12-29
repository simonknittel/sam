import { SESSION_TOKEN_COOKIE_NAMES } from "@/modules/auth/utils/sessionTokenCookie";
import { cookies } from "next/headers";

/** The token is a secret: never render it and never log it */
export const getSessionToken = async (): Promise<string | null> => {
  const cookieStore = await cookies();

  return (
    SESSION_TOKEN_COOKIE_NAMES.map((name) => cookieStore.get(name)?.value).find(
      Boolean,
    ) ?? null
  );
};
