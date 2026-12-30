import "server-only";

import { env } from "@/env";
import { requireAuthenticationPage } from "@/modules/auth/server";
import {
  ADMIN_MODE_COOKIE,
  ADMIN_MODE_COOKIE_VALUE,
  ASSUME_USER_COOKIE,
} from "@/modules/auth/utils/adminCookies";
import { getSessionToken } from "@/modules/auth/utils/getSessionToken";
import { idSchema } from "@sam-monorepo/api-contract";
import {
  createApiClient,
  type ApiClient,
  type ApiCredentials,
} from "@sam-monorepo/api-contract/client";
import { cookies } from "next/headers";
import { throwApplicationErrorForPage } from "./throwApplicationErrorForPage";

/** The API service makes the actor itself from the credentials */
const getCredentials = async (): Promise<ApiCredentials> => {
  const cookieStore = await cookies();
  // The user can change the cookie, and not each text is a valid header
  const assumedUserId = idSchema.safeParse(
    cookieStore.get(ASSUME_USER_COOKIE)?.value,
  );

  return {
    serviceCredential: env.API_SERVICE_CREDENTIAL,
    sessionToken: await getSessionToken(),
    adminMode:
      cookieStore.get(ADMIN_MODE_COOKIE)?.value === ADMIN_MODE_COOKIE_VALUE,
    assumedUserId: assumedUserId.data ?? null,
  };
};

let client: ApiClient | undefined;

/**
 * The client of the API service (`apps/api`) for `createUseCaseAction()` and for
 * a tRPC procedure. Each request has the credentials of the user of the current
 * request.
 */
export const getApiClient = () =>
  (client ??= createApiClient({
    baseUrl: env.API_URL,
    // The user waits for the answer
    requestTimeoutMilliseconds: 10_000,
    getCredentials,
  }));

/**
 * The client for a page or for a query that a page renders. It runs the gate of
 * the pages first, like `getRequestActor()`: a user without a session or
 * without the clearance gets a redirect, not an error. It maps the errors with
 * `throwApplicationErrorForPage()`.
 */
export const getRequestApiClient = async (): Promise<ApiClient> => {
  await requireAuthenticationPage();

  return {
    request: async (route, request) => {
      try {
        return await getApiClient().request(route, request);
      } catch (error) {
        return throwApplicationErrorForPage(error);
      }
    },
  };
};
