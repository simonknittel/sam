import { env } from "@/env";
import { getApplicationUrls } from "@/modules/application";
import {
  REMOTE_CONTROL_PROGRAM_SERVICE_CONNECTION_TOKEN_PATH,
  type DesktopCompanionConfiguration,
} from "@sam-monorepo/domain";

/** Short, thus a new address of a service reaches the programs soon */
const CACHE_MAX_AGE_IN_SECONDS = 5 * 60;

/**
 * The addresses of the services for the desktop companion, see
 * `DESKTOP_COMPANION_CONFIGURATION_PATH`. Public.
 */
export const GET = () => {
  const urls = getApplicationUrls();

  return Response.json(
    {
      issuer: urls.accessTokenIssuer,
      resource: urls.remoteControlProgramResourceUrl.href,
      connection_token_url: new URL(
        REMOTE_CONTROL_PROGRAM_SERVICE_CONNECTION_TOKEN_PATH,
        env.API_PUBLIC_URL,
      ).href,
    } satisfies DesktopCompanionConfiguration,
    {
      headers: {
        "Cache-Control": `public, max-age=${CACHE_MAX_AGE_IN_SECONDS}, s-maxage=${CACHE_MAX_AGE_IN_SECONDS}`,
      },
    },
  );
};
