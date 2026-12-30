import {
  getApplicationContext,
  isApplicationError,
  mapApplicationErrorToRouteResponse,
  toActor,
} from "@/modules/application";
import { requireAuthenticationApi } from "@/modules/auth/server";
import apiErrorHandler from "@/modules/common/utils/apiErrorHandler";
import {
  issueRuntimeConnectionToken,
  issueRuntimeConnectionTokenInputSchema,
} from "@sam-monorepo/application";
import { RUNTIME_CONNECTION_TOKEN_PATH } from "@sam-monorepo/domain";
import { NextResponse } from "next/server";

/**
 * A short-lived token for one connection of the browser runtime to the relay
 * service of the Remote Control Program, for the session of the app. The
 * runtime gets a token for each connection and for each renewal. The body, the
 * answer and the status codes are in "Connection and tokens" of
 * `docs/architecture/remote-control-program/README.md`. An admin who assumes a
 * user gets 403 (see `issueRuntimeConnectionToken()`).
 *
 * A route handler and not a server action: its URL stays the same after a
 * deploy, thus a runtime that is open during a deploy continues to get tokens.
 */
export async function POST(request: Request) {
  try {
    const authentication = await requireAuthenticationApi(
      RUNTIME_CONNECTION_TOKEN_PATH,
      "POST",
    );
    const body: unknown = await request.json().catch(() => null);

    return NextResponse.json(
      await issueRuntimeConnectionToken(
        getApplicationContext(),
        await toActor(authentication.session),
        issueRuntimeConnectionTokenInputSchema.parse(body),
      ),
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    if (isApplicationError(error))
      return mapApplicationErrorToRouteResponse(error);

    return apiErrorHandler(error);
  }
}
