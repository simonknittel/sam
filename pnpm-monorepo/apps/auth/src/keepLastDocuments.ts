import type { ClientMetadataFetcher, Logger } from "@sam-monorepo/application";

const MAXIMUM_DOCUMENT_COUNT = 100;

/**
 * Gives the last document of a client while its address does not answer. Else
 * the client would get `invalid_client` for a refresh, delete its tokens, and
 * the user would have to connect it again.
 */
export const keepLastDocuments = (
  { fetchDocument }: ClientMetadataFetcher,
  log: Logger,
): ClientMetadataFetcher => {
  /** The oldest one is the first */
  const bodies = new Map<string, string>();

  return {
    fetchDocument: async (url) => {
      try {
        const response = await fetchDocument(url);

        bodies.delete(url.href);
        bodies.set(url.href, response.body);
        for (const oldest of bodies.keys()) {
          if (bodies.size <= MAXIMUM_DOCUMENT_COUNT) break;
          bodies.delete(oldest);
        }

        return response;
      } catch (error) {
        const body = bodies.get(url.href);
        if (body === undefined) throw error;

        log.warn("The last document of a client is used", {
          clientId: url.href,
          error,
        });

        // The library asks again after its shortest time
        return { body, cacheControl: undefined };
      }
    },
  };
};
