import { getLoginContext } from "@/modules/oauth/utils/getLoginContext";
import {
  metadataResponse,
  temporarilyUnavailableResponse,
} from "@/modules/oauth/utils/responses";
import {
  getProtectedResourceMetadata,
  OAuthResource,
} from "@sam-monorepo/application";

/**
 * RFC 9728 section 3.1: the resource of the Remote Control Program. Public by
 * design: the client reads it before it has a token.
 */
export const GET = async () => {
  const context = getLoginContext();
  if (await context.isRemoteControlProgramTurnedOff())
    return temporarilyUnavailableResponse();

  return metadataResponse(
    getProtectedResourceMetadata(context, OAuthResource.RemoteControlProgram),
  );
};
