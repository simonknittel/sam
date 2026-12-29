import { problemSchema, toErrorOfProblem } from "../problem.js";
import type { ApiRequest, ApiResponse, ApiRoute } from "../routes/apiRoute.js";
import { ApiRequestHeader, BEARER_PREFIX } from "../routes/requestHeaders.js";

/**
 * The service did not answer correctly: no answer, a refused credential, a
 * request that the service does not accept, or a failure of the service. The
 * caller cannot correct it, thus it is not an error of the use cases.
 */
export class ApiRequestError extends Error {
  override readonly name = "ApiRequestError";

  constructor(
    route: ApiRoute,
    problem: string,
    readonly status: number | null,
    options?: ErrorOptions,
  ) {
    super(`The API request ${route.operationId} failed: ${problem}`, options);
  }
}

export interface ApiCredentials {
  /** The secret that identifies the calling host */
  readonly serviceCredential: string;
  /** Null for a request without a session, which the service refuses */
  readonly sessionToken: string | null;
  /** The service applies it only to an admin */
  readonly adminMode: boolean;
  /**
   * The user that the admin assumes. The service applies it only to an admin.
   */
  readonly assumedUserId: string | null;
}

interface ApiClientOptions {
  readonly baseUrl: string | URL;
  readonly requestTimeoutMilliseconds: number;
  readonly getCredentials: () => Promise<ApiCredentials>;
}

export interface ApiClient {
  /**
   * Throws the same errors as the use case (`ForbiddenError`,
   * `NotFoundError`, `ConflictError` and `ValidationError`), and an
   * `ApiRequestError` for each other failure.
   */
  readonly request: <Route extends ApiRoute>(
    route: Route,
    request: ApiRequest<Route>,
  ) => Promise<ApiResponse<Route>>;
}

type RequestParts = Partial<
  Record<"params" | "query" | "body", Readonly<Record<string, unknown>>>
>;

const toHeaders = ({
  serviceCredential,
  sessionToken,
  adminMode,
  assumedUserId,
}: ApiCredentials): Record<string, string> => ({
  [ApiRequestHeader.ServiceCredential]: serviceCredential,
  ...(sessionToken !== null && {
    [ApiRequestHeader.Authorization]: `${BEARER_PREFIX}${sessionToken}`,
  }),
  ...(adminMode && { [ApiRequestHeader.AdminMode]: "true" }),
  ...(assumedUserId !== null && {
    [ApiRequestHeader.AssumedUserId]: assumedUserId,
  }),
});

const PATH_PARAMETER = /:([a-z_]+)/g;

const toText = (value: unknown) =>
  value instanceof Date ? value.toISOString() : String(value);

const createUrl = (
  baseUrl: string | URL,
  route: ApiRoute,
  { params = {}, query = {} }: RequestParts,
) => {
  const path = route.path.replace(PATH_PARAMETER, (_match, name: string) =>
    encodeURIComponent(toText(params[name])),
  );
  const url = new URL(`${route.surface}${path}`, baseUrl);

  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined) url.searchParams.set(name, toText(value));
  }

  return url;
};

/** A failed request can also have an answer that is not from the service */
const toRequestError = async (route: ApiRoute, response: Response) => {
  const problem = problemSchema.safeParse(
    await response.json().catch(() => null),
  );
  if (!problem.success)
    return new ApiRequestError(
      route,
      `status ${response.status}`,
      response.status,
    );

  return (
    toErrorOfProblem(problem.data) ??
    new ApiRequestError(
      route,
      `${problem.data.code}, ${problem.data.detail}`,
      response.status,
    )
  );
};

/** The client of the API service for the hosts of this repository */
export const createApiClient = ({
  baseUrl,
  requestTimeoutMilliseconds,
  getCredentials,
}: ApiClientOptions): ApiClient => ({
  request: async (route, request) => {
    const parts: RequestParts = request;

    const headers: Record<string, string> = toHeaders(await getCredentials());
    if (parts.body) headers["content-type"] = "application/json";

    let response: Response;
    let body: unknown;
    try {
      response = await fetch(createUrl(baseUrl, route, parts), {
        method: route.method,
        headers,
        body: parts.body && JSON.stringify(parts.body),
        cache: "no-store",
        // The service never redirects, and a redirect must not get the credentials
        redirect: "error",
        signal: AbortSignal.timeout(requestTimeoutMilliseconds),
      });
      if (response.ok) body = await response.json();
    } catch (error) {
      throw new ApiRequestError(route, "no valid answer", null, {
        cause: error,
      });
    }

    if (!response.ok) throw await toRequestError(route, response);

    const output = route.response.safeParse(body);
    if (!output.success)
      throw new ApiRequestError(
        route,
        "the answer does not agree with the contract",
        response.status,
        { cause: output.error },
      );

    // The schema of the route made the output
    return output.data as ApiResponse<typeof route>;
  },
});
