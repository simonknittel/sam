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

/** The values of a query string */
type QueryText = Readonly<Record<string, string | undefined>>;

export interface ApiRoute {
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
  /** The default is 200 */
  readonly successStatus?: 200 | 201;
  readonly params?: z.ZodObject;
  /**
   * Reads text: use `z.coerce.number<string>()` for a number, and
   * `z.stringbool()` for a boolean (`z.coerce.boolean()` reads "false" as
   * true)
   */
  readonly query?: z.ZodObject & z.ZodType<unknown, QueryText>;
  readonly body?: z.ZodObject;
  /**
   * Not a strict object: during a release, the client of the older version
   * gets the response of the newer version and must ignore a new field.
   */
  readonly response: z.ZodType;
}

/** The value after its transfer as JSON */
type Json<Value> = Value extends Date
  ? string
  : Value extends object
    ? { [Key in keyof Value]: Json<Value[Key]> }
    : Value;

/**
 * The app parses the input of a form with the schema and sends the output,
 * and the service parses it again. Thus the output must also be a valid
 * input: a transform of "" to null is not permitted.
 */
type SendableBody<Route extends ApiRoute> = Route["body"] extends z.ZodObject
  ? Json<z.output<Route["body"]>> extends z.input<Route["body"]>
    ? unknown
    : { readonly body: "The output of the schema is not a valid input" }
  : unknown;

export const defineRoute = <const Route extends ApiRoute>(
  route: Route & SendableBody<Route>,
): Route => route;

type RoutePartName = "params" | "query" | "body";

/** The parts of the request that the route has, after their validation */
export type ApiRequest<Route extends ApiRoute> = {
  readonly [
    Name in RoutePartName as Route[Name] extends z.ZodObject ? Name : never
  ]: z.output<Route[Name]>;
};

export type ApiResponse<Route extends ApiRoute> = z.output<Route["response"]>;
