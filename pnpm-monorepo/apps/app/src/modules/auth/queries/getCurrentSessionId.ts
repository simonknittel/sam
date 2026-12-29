import { getApplicationContext } from "@/modules/application";
import { getSessionToken } from "@/modules/auth/utils/getSessionToken";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import {
  findSessionIdByToken,
  findSessionIdByTokenInputSchema,
} from "@sam-monorepo/application";
import { cache } from "react";

/**
 * Everything downstream uses the id: the session token must never be rendered
 * or compared against.
 */
export const getCurrentSessionId = cache(
  withTrace("getCurrentSessionId", async () => {
    const sessionToken = await getSessionToken();
    if (!sessionToken) return null;

    // A cookie that no session token can match is no session
    const input = findSessionIdByTokenInputSchema.safeParse({
      session_token: sessionToken,
    });
    if (!input.success) return null;

    return findSessionIdByToken(getApplicationContext(), input.data);
  }),
);
