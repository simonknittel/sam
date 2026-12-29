import { getApplicationUrls } from "@/modules/application";
import { metadataResponse } from "@/modules/oauth/utils/responses";
import { getDesktopCompanionClientMetadataDocument } from "@sam-monorepo/application";

/**
 * The Client ID Metadata Document of the desktop companion at the OAuth login
 * of the app, on its client id. Public.
 */
export const GET = () =>
  metadataResponse(
    getDesktopCompanionClientMetadataDocument({ urls: getApplicationUrls() }),
  );
