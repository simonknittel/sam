import { env } from "@/env";
import { authOptions } from "@/modules/auth/server";
import { getLoginErrorPath, LoginError } from "@/modules/auth/utils/loginError";
import { log } from "@/modules/logging";
import NextAuth from "next-auth";
import { NextResponse } from "next/server";

/**
 * Public by design: the callbacks of `authOptions` refuse banned users and
 * users who are not members of the Discord guild.
 *
 * The App Router handler of NextAuth has the type `any`.
 */
const handler = NextAuth(authOptions) as (
  request: Request,
  context: RouteContext<"/api/auth/[...nextauth]">,
) => Promise<Response>;

/**
 * Discord sends `access_denied` to the callback when the user cancels the
 * login. next-auth gives the same error code for this as for a failure.
 */
const handleGet = async (
  request: Request,
  context: RouteContext<"/api/auth/[...nextauth]">,
) => {
  const { nextauth } = await context.params;
  const isCancelledLogin =
    nextauth.join("/") === "callback/discord" &&
    new URL(request.url).searchParams.get("error") === "access_denied";

  if (isCancelledLogin) {
    log.info("Login cancelled at Discord");
    return NextResponse.redirect(
      // `request.url` has the internal address of the server
      new URL(getLoginErrorPath(LoginError.LoginCancelled), env.APP_BASE_URL),
    );
  }

  return handler(request, context);
};

export { handleGet as GET, handler as POST };
