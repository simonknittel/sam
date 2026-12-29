import { env } from "@/env";
import { metadataResponse } from "@/modules/oauth/utils/responses";
import { createApplicationUrls } from "@sam-monorepo/application";
import {
  REMOTE_CONTROL_PROGRAM_SERVICE_CONNECTION_TOKEN_PATH,
  type DesktopCompanionConfiguration,
} from "@sam-monorepo/domain";

/**
 * The addresses of the services for the desktop companion, see
 * `DESKTOP_COMPANION_CONFIGURATION_PATH`. Public.
 */
export const GET = () => {
  const urls = createApplicationUrls({
    baseUrl: env.APP_BASE_URL,
    publicUploadBaseUrl: "",
    services: {
      apiBaseUrl: env.API_PUBLIC_URL,
      authBaseUrl: env.AUTH_PUBLIC_URL,
    },
  });

  return metadataResponse({
    issuer: urls.accessTokenIssuer,
    resource: urls.remoteControlProgramResourceUrl.href,
    connection_token_url: new URL(
      REMOTE_CONTROL_PROGRAM_SERVICE_CONNECTION_TOKEN_PATH,
      env.API_PUBLIC_URL,
    ).href,
  } satisfies DesktopCompanionConfiguration);
};
