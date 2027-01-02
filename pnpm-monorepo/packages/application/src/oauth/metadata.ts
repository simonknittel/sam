import type { ApplicationContext } from "../context.js";
import {
  getOAuthResourceScope,
  getOAuthResourceUrl,
  type OAuthResource,
} from "./resources.js";

/** The protected resource metadata of one resource (RFC 9728) */
export const getProtectedResourceMetadata = (
  context: Pick<ApplicationContext, "urls">,
  resource: OAuthResource,
) => ({
  resource: getOAuthResourceUrl(context, resource).href,
  authorization_servers: [context.urls.accessTokenIssuer],
  scopes_supported: [getOAuthResourceScope(resource)],
  bearer_methods_supported: ["header"],
});
