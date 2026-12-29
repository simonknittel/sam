import * as z from "zod";
import { MAX_URL_LENGTH } from "./constants.js";

/** Limits of the arrays of a document, against large documents */
const MAX_REDIRECT_URIS = 10;
const MAX_TYPES = 10;

const PUBLIC_CLIENT_AUTH_METHOD = "none";

/**
 * draft-ietf-oauth-client-id-metadata-document. `client_id` must be the URL of
 * the document, character for character.
 */
export const createClientMetadataDocumentSchema = (clientId: string) =>
  z
    .object({
      client_id: z.literal(clientId),
      client_name: z.string().trim().min(1).max(100),
      redirect_uris: z
        .array(z.url().max(MAX_URL_LENGTH))
        .min(1)
        .max(MAX_REDIRECT_URIS),
      token_endpoint_auth_method: z.string().max(100).optional(),
      token_endpoint_auth_methods_supported: z
        .array(z.string().max(100))
        .max(MAX_TYPES)
        .optional(),
      client_uri: z.url().max(MAX_URL_LENGTH).optional(),
      logo_uri: z.url().max(MAX_URL_LENGTH).optional(),
      scope: z.string().max(1000).optional(),
      grant_types: z.array(z.string().max(100)).max(MAX_TYPES).optional(),
      response_types: z.array(z.string().max(100)).max(MAX_TYPES).optional(),
    })
    /**
     * The token endpoint supports only public clients (`none`). A client
     * gives its methods either as one `token_endpoint_auth_method` or as a
     * list (ChatGPT gives `private_key_jwt` as its default and `none` in the
     * list); the client selects from the intersection with the methods of
     * the server.
     */
    .refine(
      (document) =>
        document.token_endpoint_auth_methods_supported?.includes(
          PUBLIC_CLIENT_AUTH_METHOD,
        ) ||
        (document.token_endpoint_auth_method ?? PUBLIC_CLIENT_AUTH_METHOD) ===
          PUBLIC_CLIENT_AUTH_METHOD,
      { message: "The client does not support the public client method" },
    );

export type ClientMetadataDocument = z.infer<
  ReturnType<typeof createClientMetadataDocumentSchema>
>;

/**
 * Gives the URL of a client id, or null when the client id is not a valid
 * Client ID Metadata Document URL: `https`, a path, no fragment, no
 * credentials.
 *
 * The client id must be in the normalized form of the URL parser. Thus dot
 * segments, an uppercase host and other forms with two meanings are refused,
 * and the URL that the server fetches is the client id.
 */
export const parseClientId = (clientId: string): URL | null => {
  const url = URL.parse(clientId);
  if (url?.href !== clientId || url.protocol !== "https:") return null;

  // `URL.hash` is empty also for a URL that ends with "#"
  if (clientId.includes("#") || url.username || url.password) return null;

  return url.pathname === "/" ? null : url;
};
