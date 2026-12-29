import { REMOTE_CONTROL_PROGRAM_RESOURCE_PATH } from "@sam-monorepo/domain";
import { createActor, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { getDesktopCompanionClientId } from "./desktopCompanionClient.js";
import { OAuthTokenError, OAuthTokenErrorCode } from "./errors.js";

/**
 * The context of the use cases of the OAuth login of the app: the app is the
 * issuer of the access tokens, and the resource has an address of the app
 */
export const createAppLoginContext = (
  context: ApplicationContext,
): ApplicationContext => ({
  ...context,
  urls: {
    ...context.urls,
    accessTokenIssuer: context.urls.issuer,
    remoteControlProgramResourceUrl: new URL(
      REMOTE_CONTROL_PROGRAM_RESOURCE_PATH,
      context.urls.baseUrl,
    ),
  },
});

/**
 * The desktop companion never has admin mode (decision 35 of the Remote
 * Control Program): an admin needs `remoteControlProgram;use`, also at the
 * consent
 */
export const toDesktopCompanionActor = (actor: Actor): Actor =>
  actor.adminMode ? createActor({ ...actor, adminMode: false }) : actor;

/** @throws OAuthTokenError for each client except the desktop companion */
export const requireAppLoginClient = (
  context: ApplicationContext,
  clientId: string,
) => {
  if (clientId !== getDesktopCompanionClientId(context))
    throw new OAuthTokenError(
      OAuthTokenErrorCode.InvalidClient,
      "The client is not known",
    );
};

/** @throws OAuthTokenError for a `resource` parameter with another resource */
export const requireAppLoginResource = (
  { urls }: ApplicationContext,
  resource: string | undefined,
) => {
  if (
    resource !== undefined &&
    resource !== urls.remoteControlProgramResourceUrl.href
  )
    throw new OAuthTokenError(
      OAuthTokenErrorCode.InvalidTarget,
      "The client cannot get tokens for this resource",
    );
};
