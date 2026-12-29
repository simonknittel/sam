import type * as z from "zod";

export enum HttpMethod {
  Get = "GET",
  Post = "POST",
  Patch = "PATCH",
  Delete = "DELETE",
}

export enum ApiSurface {
  /**
   * `/v1`: also for external apps. Only additions are permitted, because an
   * external app does not change together with the service.
   */
  Public = "/v1",
  /**
   * `/internal`: only for the hosts of this repository. It must only work with
   * the app of the release before.
   */
  FirstParty = "/internal",
}

/** Undefined: the route has no such part */
export type RoutePart = z.ZodObject | undefined;

export interface ApiRoute<
  Params extends RoutePart = RoutePart,
  Query extends RoutePart = RoutePart,
  Body extends RoutePart = RoutePart,
  Response extends z.ZodType = z.ZodType,
> {
  /** Lowercase snake_case, unique in all routes */
  readonly operationId: string;
  readonly surface: ApiSurface;
  readonly method: HttpMethod;
  /**
   * The path after the prefix of the surface. A parameter has the form
   * `:penalty_entry_id`, with the name of its field in `params`.
   */
  readonly path: `/${string}`;
  /** Groups the routes in the OpenAPI document */
  readonly tag: string;
  readonly summary: string;
  readonly successStatus: 200 | 201;
  readonly params: Params;
  /** The values are text, thus a number needs `z.coerce` */
  readonly query: Query;
  readonly body: Body;
  /**
   * Not a strict object: during a release, the client of the older version
   * gets the response of the newer version and must ignore a new field.
   */
  readonly response: Response;
}

interface ApiRouteDefinition<
  Params extends RoutePart,
  Query extends RoutePart,
  Body extends RoutePart,
  Response extends z.ZodType,
> extends Omit<
  ApiRoute<Params, Query, Body, Response>,
  "params" | "query" | "body" | "successStatus"
> {
  readonly successStatus?: 200 | 201;
  readonly params?: Params;
  readonly query?: Query;
  readonly body?: Body;
}

export const defineRoute = <
  Response extends z.ZodType,
  Params extends RoutePart = undefined,
  Query extends RoutePart = undefined,
  Body extends RoutePart = undefined,
>({
  successStatus = 200,
  params,
  query,
  body,
  ...definition
}: ApiRouteDefinition<Params, Query, Body, Response>): ApiRoute<
  Params,
  Query,
  Body,
  Response
> => ({
  ...definition,
  successStatus,
  // Without the part, its type is the default `undefined`
  params: params as Params,
  query: query as Query,
  body: body as Body,
});

type RoutePartName = "params" | "query" | "body";

/** The parts of the request that the route has, after their validation */
export type ApiRequest<Route extends ApiRoute> = {
  readonly [
    Name in RoutePartName as Route[Name] extends z.ZodObject ? Name : never
  ]: z.output<Route[Name]>;
};

export type ApiResponse<Route extends ApiRoute> = z.output<Route["response"]>;
