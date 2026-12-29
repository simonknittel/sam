import {
  PROBLEM_CONTENT_TYPE,
  problemSchema,
  type ApiRequest,
  type ApiResponse,
  type ApiRoute,
} from "@sam-monorepo/api-contract/routes";
import type { Actor, ApplicationContext } from "@sam-monorepo/application";
import type { FastifyInstance } from "fastify";

declare module "fastify" {
  interface FastifyRequest {
    /** The authentication sets it before the handler of an API route */
    actor: Actor | null;
  }
}

export type RouteHandler<Route extends ApiRoute> = (
  context: ApplicationContext,
  actor: Actor,
  request: ApiRequest<Route>,
) => Promise<ApiResponse<Route>>;

/**
 * Registers a route of the contract. Fastify validates the parts of the
 * request and the response with the schemas of the route.
 */
export const registerRoute = <Route extends ApiRoute>(
  server: FastifyInstance,
  context: ApplicationContext,
  route: Route,
  handler: RouteHandler<Route>,
) => {
  const { params, query, body } = route;

  server.route({
    method: route.method,
    url: `${route.surface}${route.path}`,
    schema: {
      operationId: route.operationId,
      summary: route.summary,
      tags: [route.tag],
      ...(params && { params }),
      ...(query && { querystring: query }),
      ...(body && { body }),
      response: {
        [route.successStatus]: route.response,
        default: {
          description: "Problem details (RFC 9457)",
          content: { [PROBLEM_CONTENT_TYPE]: { schema: problemSchema } },
        },
      },
    },
    handler: async (request, reply) => {
      const { actor } = request;
      if (!actor) throw new Error("The request is not authenticated");

      const output = await handler(
        context,
        actor,
        // Fastify validated the parts with the schemas of the route
        {
          params: request.params,
          query: request.query,
          body: request.body,
        } as unknown as ApiRequest<Route>,
      );

      return reply.code(route.successStatus).send(output);
    },
  });
};
