import { env } from "@/env";
import { authenticate } from "@/modules/auth/server";
import { log } from "@/modules/logging";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import type { KillSwitchUnleashFlag } from "@sam-monorepo/domain";
import { evaluateFlags, flagsClient, getDefinitions } from "@unleash/nextjs";
import { unstable_cache } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import type { UNLEASH_FLAG } from "./UNLEASH_FLAG";

/** Without the configuration, each flag is off */
export const isUnleashConfigured = () =>
  Boolean(env.UNLEASH_SERVER_API_URL && env.UNLEASH_SERVER_API_TOKEN);

/**
 * The definitions are the same for all users, thus all requests share them.
 *
 * Do not use `next.revalidate` in the `fetchOptions` instead: the SDK sends the
 * ETag of its last answer. The fetch cache of Next.js has no entry for a
 * request with this header, and does not store the answer 304. Thus each flag
 * would cause a request to Unleash.
 */
const getCachedDefinitions = unstable_cache(
  async () => {
    const definitions = await getDefinitions({
      fetchOptions: { signal: AbortSignal.timeout(5000) },
    });

    // The SDK also returns the body of an error answer. The exception keeps it out of the cache.
    if (!Array.isArray(definitions.features))
      throw new Error("Unleash sent an answer without flag definitions");

    return definitions;
  },
  ["unleash_definitions", env.UNLEASH_SERVER_API_URL ?? ""],
  { revalidate: env.UNLEASH_REVALIDATE_SECONDS },
);

/**
 * False without the configuration of Unleash and after an error.
 * `evaluateFlags()` adds the app name to the context.
 */
const evaluateUnleashFlag = async (
  name: UNLEASH_FLAG | KillSwitchUnleashFlag,
  getUserId: () => Promise<string | undefined>,
) => {
  try {
    if (!isUnleashConfigured()) {
      log.info(
        "Missing environment variables for Unleash. Returning false for all flags.",
      );
      return false;
    }

    const userId = await getUserId();

    const { toggles } = evaluateFlags(await getCachedDefinitions(), {
      userId,
    });

    const flags = flagsClient(toggles);

    return flags.isEnabled(name);
  } catch (error) {
    unstable_rethrow(error);
    log.error("Error fetching feature flag", {
      error,
    });
    return false;
  }
};

/** Evaluates the flag with the user of the request, when there is one */
export const getUnleashFlag = cache(
  withTrace(
    "getUnleashFlag",
    async (name: UNLEASH_FLAG | KillSwitchUnleashFlag) =>
      evaluateUnleashFlag(name, async () => {
        const authentication = await authenticate();
        return authentication ? authentication.session.user.id : undefined;
      }),
  ),
);

/**
 * Evaluates the flag with a known user, for example the actor of a use case.
 * A tRPC procedure or a route handler already has the session: thus the flag
 * does not read the session again (React `cache` does not apply there).
 */
export const getUnleashFlagForUser = cache(
  withTrace(
    "getUnleashFlagForUser",
    async (name: UNLEASH_FLAG, userId: string) =>
      evaluateUnleashFlag(name, () => Promise.resolve(userId)),
  ),
);

/**
 * Evaluates the flag of the Remote Control Program without the user: the flag
 * is a switch of the organization, and the relay service has no user, thus
 * the app and the relay service give the same answer
 */
export const getRemoteControlProgramUnleashFlag = cache(
  withTrace(
    "getRemoteControlProgramUnleashFlag",
    async (name: KillSwitchUnleashFlag) =>
      evaluateUnleashFlag(name, () => Promise.resolve(undefined)),
  ),
);
