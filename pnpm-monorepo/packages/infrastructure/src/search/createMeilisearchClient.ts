export interface MeilisearchClientOptions {
  readonly url: string;
  readonly apiKey: string;
  readonly requestTimeoutMilliseconds: number;
}

export class MeilisearchError extends Error {
  override readonly name = "MeilisearchError";

  constructor(
    readonly status: number,
    /** For example `index_not_found` */
    readonly code: string,
  ) {
    super(`Meilisearch answered with the status ${status} (${code})`);
  }
}

export enum MeilisearchMethod {
  Get = "GET",
  Patch = "PATCH",
  Post = "POST",
  Put = "PUT",
}

const readErrorCode = async (response: Response): Promise<string> => {
  try {
    const body: unknown = await response.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "code" in body &&
      typeof body.code === "string"
    )
      return body.code;
  } catch {
    // For example the error page of a proxy
  }

  return "unknown";
};

/**
 * The searches go in the body of a POST request, never in the URL: servers
 * write URLs to their logs.
 */
export const createMeilisearchClient =
  ({ url, apiKey, requestTimeoutMilliseconds }: MeilisearchClientOptions) =>
  async (
    method: MeilisearchMethod,
    path: string,
    body?: unknown,
  ): Promise<unknown> => {
    const response = await fetch(new URL(path, url), {
      method,
      headers: {
        authorization: `Bearer ${apiKey}`,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(requestTimeoutMilliseconds),
    });
    if (!response.ok)
      throw new MeilisearchError(
        response.status,
        await readErrorCode(response),
      );

    return response.json();
  };

export type MeilisearchClient = ReturnType<typeof createMeilisearchClient>;
