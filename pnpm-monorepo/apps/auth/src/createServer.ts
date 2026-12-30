import {
  getOAuthResourceOfClient,
  getOAuthResourceScope,
  type ApplicationContext,
  type OAuthResource,
} from "@sam-monorepo/application";
import type { DiscordUserClient } from "@sam-monorepo/infrastructure";
import {
  HEALTH_PATH,
  registerHealthRoute,
} from "@sam-monorepo/infrastructure/service";
import fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
  type HTTPMethods,
} from "fastify";
import type { JWK } from "jose";
import {
  createCookieNames,
  createCookieOptions,
  removeSessionCookie,
} from "./cookies.js";
import { createProvider } from "./createProvider.js";
import type { DiscordLogin } from "./discordLogin.js";
import { registerFontRoute } from "./fontRoute.js";
import { registerInteractionRoutes } from "./interactionRoutes.js";
import { AUTHORIZATION_PATH, KEY_SET_PATH } from "./paths.js";

const REQUEST_TIMEOUT_MILLISECONDS = 30_000;

export interface ServerOptions {
  readonly context: ApplicationContext;
  readonly signingKeys: readonly JWK[];
  readonly cookieKeys: readonly string[];
  readonly discordLogin: DiscordLogin;
  readonly discordUserClient: DiscordUserClient;
  readonly isResourceTurnedOff: (resource: OAuthResource) => Promise<boolean>;
  readonly isHealthy: () => Promise<boolean>;
}

/** The public paths of the library */
const PROVIDER_ROUTES: readonly {
  readonly method: HTTPMethods[];
  readonly url: string;
}[] = [
  { method: ["POST", "OPTIONS"], url: "/token" },
  { method: ["POST", "OPTIONS"], url: "/revoke" },
  { method: ["GET", "OPTIONS"], url: KEY_SET_PATH },
  {
    method: ["GET", "OPTIONS"],
    url: "/.well-known/oauth-authorization-server",
  },
];

export const createServer = async ({
  context,
  signingKeys,
  cookieKeys,
  discordLogin,
  discordUserClient,
  isResourceTurnedOff,
  isHealthy,
}: ServerOptions): Promise<FastifyInstance> => {
  const issuer = new URL(context.urls.accessTokenIssuer);
  const isSecure = issuer.protocol === "https:";
  const cookieNames = createCookieNames(isSecure);
  const cookieOptions = createCookieOptions(isSecure);
  const provider = createProvider({
    context,
    signingKeys,
    cookieKeys,
    cookieNames,
    cookieOptions,
    isResourceTurnedOff,
  });
  const handleProviderRequest = provider.callback();

  const server = fastify({
    exposeHeadRoutes: false,
    requestTimeout: REQUEST_TIMEOUT_MILLISECONDS,
  });

  let isStopping = false;
  server.addHook("preClose", async () => {
    isStopping = true;
  });
  server.addHook("onRequest", async (request, reply) => {
    // Else the stop waits for the end of the keep-alive time of the connection
    if (isStopping) reply.raw.setHeader("connection", "close");
    // The API service reads the keys in the private network
    if ([HEALTH_PATH, KEY_SET_PATH].includes(request.url)) return;

    // The library makes its addresses from these headers
    if (request.headers.host !== issuer.host)
      return reply.code(421).send({ error: "misdirected_request" });
    const { headers } = request.raw;
    delete headers["x-forwarded-host"];
    headers["x-forwarded-proto"] = issuer.protocol.replace(":", "");
  });

  registerHealthRoute(server, isHealthy);
  await registerFontRoute(server);
  registerInteractionRoutes(server, {
    context,
    provider,
    discordLogin,
    discordUserClient,
    cookieNames,
    cookieOptions,
  });

  server.register(async (routes) => {
    // The library reads the body itself
    routes.removeAllContentTypeParsers();
    routes.addContentTypeParser("*", (_request, _payload, done) => {
      done(null);
    });

    const forward = async (
      request: FastifyRequest,
      reply: FastifyReply,
    ): Promise<void> => {
      reply.hijack();
      await handleProviderRequest(request.raw, reply.raw);
    };
    for (const route of PROVIDER_ROUTES)
      routes.route({ ...route, handler: forward });

    /**
     * Continues an authorization request after the login or the consent.
     *
     * The library would accept a new request on this path, or redirect an error
     * to an address of the query. Thus the path must have an identifier, and
     * the query is removed.
     */
    routes.get<{ Params: { uid: string } }>(
      `${AUTHORIZATION_PATH}/:uid(^[\\w-]+$)`,
      (request, reply) => {
        request.raw.url = `${AUTHORIZATION_PATH}/${request.params.uid}`;

        return forward(request, reply);
      },
    );

    /**
     * Each authorization request starts without the session of an earlier one:
     * the service remembers nobody, thus a logout in SAM leaves no login here.
     *
     * The client id selects the resource, which has one scope. Thus a client
     * that asks for all scopes of the metadata, or for none, still connects.
     */
    routes.get<{ Querystring: Record<string, string | string[]> }>(
      AUTHORIZATION_PATH,
      async (request, reply) => {
        const url = new URL(request.url, issuer);
        const clientId = url.searchParams.get("client_id");
        if (clientId)
          url.searchParams.set(
            "scope",
            getOAuthResourceScope(getOAuthResourceOfClient(context, clientId)),
          );
        // Only the answer in the query
        url.searchParams.delete("response_mode");
        request.raw.url = `${url.pathname}${url.search}`;

        const { cookie } = request.raw.headers;
        if (cookie)
          request.raw.headers.cookie = removeSessionCookie(cookie, cookieNames);
        provider
          .createContext(request.raw, reply.raw)
          .cookies.set(cookieNames.session, null, cookieOptions);

        await forward(request, reply);
      },
    );
  });

  await server.ready();
  return server;
};
