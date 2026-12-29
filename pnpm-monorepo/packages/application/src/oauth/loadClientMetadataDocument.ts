import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import {
  createClientMetadataDocumentSchema,
  parseClientId,
} from "./clientMetadataDocument.js";
import { isLoopbackHostname } from "./constants.js";
import { isPermittedRedirectUri } from "./matchRedirectUri.js";

export interface LoadedClientMetadataDocument {
  /** The members that the login service uses, with its own values for the rest */
  readonly document: Readonly<Record<string, string | string[]>>;
  readonly cacheControl: string | undefined;
}

/**
 * The Client ID Metadata Document of a client. The client id is user input of
 * a person who is not signed in: the port `clientMetadata` prevents a
 * Server-Side Request Forgery.
 *
 * Each client is a public client: it proves itself with PKCE. A document can
 * list other grant types and methods (Claude.ai and ChatGPT do), and the
 * library refuses a type that it does not know, thus they are left out.
 *
 * @throws Error with an English message without data of the response
 */
export const loadClientMetadataDocument = (
  context: ApplicationContext,
  clientId: string,
): Promise<LoadedClientMetadataDocument> =>
  withSpan(context, "loadClientMetadataDocument", async () => {
    const url = parseClientId(clientId, false);
    if (!url) throw new Error("The client id is not the URL of a document");
    if (!context.clientMetadata)
      throw new Error("The host cannot fetch client metadata documents");

    const response = await context.clientMetadata.fetchDocument(url, {
      allowLoopback:
        context.allowInsecureLoopbackClientIds &&
        isLoopbackHostname(url.hostname),
    });

    const result = createClientMetadataDocumentSchema(clientId).safeParse(
      JSON.parse(response.body),
    );
    if (!result.success) {
      context.log.warn("The client metadata document is not valid", {
        clientId,
        issues: result.error.issues.map(({ path, code }) => ({ path, code })),
      });
      throw new Error("The client metadata document is not valid");
    }

    const { client_name, redirect_uris } = result.data;

    return {
      document: {
        client_id: clientId,
        client_name,
        redirect_uris: redirect_uris.filter(isPermittedRedirectUri),
        // Permits each port of a loopback redirect URI (RFC 8252 section 7.3)
        application_type: "native",
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      },
      cacheControl: response.cacheControl,
    };
  });
