import "server-only";

import { env } from "@/env";
import { requireAuthenticationPage } from "@/modules/auth/server";
import {
  ADMIN_MODE_COOKIE,
  ADMIN_MODE_COOKIE_VALUE,
  ASSUME_USER_COOKIE,
} from "@/modules/auth/utils/adminCookies";
import { getSessionToken } from "@/modules/auth/utils/getSessionToken";
import {
  createApiClient,
  type ApiClient,
} from "@sam-monorepo/api-contract/client";
import {
  ApiRequestHeader,
  BEARER_PREFIX,
} from "@sam-monorepo/api-contract/routes";
import { cookies } from "next/headers";

/**
 * The API service makes the actor itself from the session token. It applies the
 * two cookies of the admin toolbar only to an admin.
 */
const getHeaders = async () => {
  const [sessionToken, cookieStore] = await Promise.all([
    getSessionToken(),
    cookies(),
  ]);
  const assumedUserId = cookieStore.get(ASSUME_USER_COOKIE)?.value;

  return {
    [ApiRequestHeader.ServiceCredential]: env.API_SERVICE_CREDENTIAL,
    ...(sessionToken && {
      [ApiRequestHeader.Authorization]: `${BEARER_PREFIX}${sessionToken}`,
    }),
    ...(cookieStore.get(ADMIN_MODE_COOKIE)?.value ===
      ADMIN_MODE_COOKIE_VALUE && { [ApiRequestHeader.AdminMode]: "true" }),
    ...(assumedUserId && { [ApiRequestHeader.AssumedUserId]: assumedUserId }),
  };
};

let client: ApiClient | undefined;

/**
 * The client of the API service (`apps/api`) for a server action. Each request
 * has the credentials of the user of the current request.
 */
export const getApiClient = () =>
  (client ??= createApiClient({
    baseUrl: env.API_URL,
    // The user waits for the answer
    requestTimeoutMilliseconds: 10_000,
    getHeaders,
  }));

/**
 * The client for a page. Runs the gate of the pages first, like
 * `getRequestActor()`: a user without a session or without the clearance gets
 * a redirect, not an error.
 */
export const getRequestApiClient = async () => {
  await requireAuthenticationPage();

  return getApiClient();
};
