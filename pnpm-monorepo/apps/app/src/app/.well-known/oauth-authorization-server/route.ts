import { getApplicationUrls } from "@/modules/application";
import { metadataResponse } from "@/modules/oauth/utils/responses";
import { getAuthorizationServerMetadata } from "@sam-monorepo/application";

/** RFC 8414. Public by design: the client reads it before it has a token. */
export const GET = () =>
  metadataResponse(
    getAuthorizationServerMetadata({ urls: getApplicationUrls() }),
  );
