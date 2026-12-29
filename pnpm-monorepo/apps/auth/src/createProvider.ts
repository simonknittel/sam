import {
  ACCESS_TOKEN_LIFETIME_IN_SECONDS,
  AUTHORIZATION_CODE_LIFETIME_IN_MILLISECONDS,
  DESKTOP_COMPANION_CLIENT_NAME,
  getOAuthResourceOfClient,
  getOAuthResourceScope,
  getOAuthResourceUrl,
  loadClientMetadataDocument,
  loadOAuthAccess,
  REFRESH_TOKEN_LIFETIME_IN_MILLISECONDS,
  SIGNING_KEY_ALGORITHM,
  type ApplicationContext,
  type OAuthResource,
} from "@sam-monorepo/application";
import {
  DESKTOP_COMPANION_CLIENT_ID,
  DESKTOP_COMPANION_REDIRECT_URI,
} from "@sam-monorepo/domain";
import type { JWK } from "jose";
import { errors, Provider, type Configuration, type JWKS } from "oidc-provider";
import {
  INTERACTION_LIFETIME_IN_SECONDS,
  type CookieNames,
  type CookieOptions,
} from "./cookies.js";
import { renderMessagePage, type Message } from "./pages/messagePage.js";
import {
  createRequestErrorMessage,
  EXPIRED_MESSAGE,
  UNEXPECTED_ERROR_MESSAGE,
} from "./pages/messages.js";
import { createPageHeaders } from "./pages/page.js";
import { AUTHORIZATION_PATH, getInteractionPath } from "./paths.js";
import { createProviderStorage } from "./providerStorage.js";

export interface ProviderOptions {
  readonly context: ApplicationContext;
  /** The first one signs */
  readonly signingKeys: readonly JWK[];
  /** The first one signs */
  readonly cookieKeys: readonly string[];
  readonly cookieNames: CookieNames;
  readonly cookieOptions: CookieOptions;
  readonly isResourceTurnedOff: (resource: OAuthResource) => Promise<boolean>;
}

type ProviderContext = Parameters<NonNullable<Configuration["renderError"]>>[0];

/** The kill switch of the resource is on */
class TemporarilyUnavailable extends errors.CustomOIDCProviderError {
  override readonly status = 503;
  override readonly statusCode = 503;

  constructor() {
    super("temporarily_unavailable", "The resource is turned off");
  }
}

const sendMessagePage = (
  ctx: ProviderContext,
  status: number,
  message: Message,
) => {
  ctx.status = status;
  ctx.set(createPageHeaders());
  ctx.body = renderMessagePage(message);
};

const toErrorMessage = (error: Error, errorCode: string) => {
  if (error instanceof errors.SessionNotFound) return EXPIRED_MESSAGE;
  if (errorCode === "server_error") return UNEXPECTED_ERROR_MESSAGE;

  return createRequestErrorMessage(errorCode);
};

/**
 * An error of an authorization request goes to the client only when the
 * person clicks the link. An automatic redirect would make the service an open
 * redirector, because each Client ID Metadata Document is a valid client.
 */
const stopRedirectOfErrors = (provider: Provider) => {
  provider.use(async (ctx, next) => {
    await next();
    if (ctx.path !== AUTHORIZATION_PATH) return;

    const target = ctx.response.get("location");
    const targetUrl = target ? new URL(target, provider.issuer) : null;
    if (!targetUrl || targetUrl.origin === new URL(provider.issuer).origin)
      return;

    ctx.remove("location");
    sendMessagePage(
      ctx as ProviderContext,
      400,
      createRequestErrorMessage(
        targetUrl.searchParams.get("error") ?? "",
        targetUrl.href,
      ),
    );
  });
};

/**
 * The OAuth authorization server. It has only what the clients of SAM need: the
 * authorization code grant with PKCE and refresh tokens, for public clients.
 */
export const createProvider = ({
  context,
  signingKeys,
  cookieKeys,
  cookieNames,
  cookieOptions,
  isResourceTurnedOff,
}: ProviderOptions) => {
  const provider = new Provider(context.urls.accessTokenIssuer, {
    adapter: createProviderStorage(context),
    jwks: { keys: [...signingKeys] } as JWKS,
    cookies: {
      keys: [...cookieKeys],
      names: {
        session: cookieNames.session,
        interaction: cookieNames.interaction,
        resume: cookieNames.resume,
      },
      long: cookieOptions,
      short: cookieOptions,
    },
    routes: {
      authorization: AUTHORIZATION_PATH,
      token: "/token",
      revocation: "/revoke",
      jwks: "/.well-known/jwks.json",
    },
    ttl: {
      AccessToken: ACCESS_TOKEN_LIFETIME_IN_SECONDS,
      AuthorizationCode: AUTHORIZATION_CODE_LIFETIME_IN_MILLISECONDS / 1000,
      Interaction: INTERACTION_LIFETIME_IN_SECONDS,
      RefreshToken: REFRESH_TOKEN_LIFETIME_IN_MILLISECONDS / 1000,
      Session: INTERACTION_LIFETIME_IN_SECONDS,
    },

    clients: [
      {
        client_id: DESKTOP_COMPANION_CLIENT_ID,
        client_name: DESKTOP_COMPANION_CLIENT_NAME,
        // Permits each port of the redirect URI
        application_type: "native",
        redirect_uris: [DESKTOP_COMPANION_REDIRECT_URI],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      },
    ],
    clientAuthMethods: ["none"],
    clientDefaults: { id_token_signed_response_alg: SIGNING_KEY_ALGORITHM },
    responseTypes: ["code"],
    pkce: { required: () => true },
    // The scopes belong to the resources
    scopes: [],
    claims: {},

    // The library fetches only the documents of the clients
    fetch: async (url) => {
      const { document, cacheControl } = await loadClientMetadataDocument(
        context,
        String(url),
      );

      return Response.json(document, {
        headers: cacheControl ? { "cache-control": cacheControl } : {},
      });
    },

    findAccount: async (ctx, userId) => {
      const { client, route } = ctx.oidc;

      // Before the tokens, the consent page checks the access and tells the
      // reason of a refusal
      if (route === "token" && client) {
        const { refusal } = await loadOAuthAccess(context, {
          userId,
          resource: getOAuthResourceOfClient(context, client.clientId),
        });
        if (refusal) return undefined;
      }

      return { accountId: userId, claims: async () => ({ sub: userId }) };
    },
    extraTokenClaims: async (_ctx, token) =>
      "grantId" in token ? { grant_id: token.grantId } : undefined,
    issueRefreshToken: async () => true,
    rotateRefreshToken: true,
    expiresWithSession: async () => false,

    interactions: {
      url: (_ctx, interaction) => getInteractionPath(interaction.uid),
    },
    renderError: (ctx, out, error) => {
      sendMessagePage(ctx, ctx.status, toErrorMessage(error, out.error));
    },

    features: {
      clientIdMetadataDocument: { enabled: true, ack: "draft-03" },
      resourceIndicators: {
        enabled: true,
        defaultResource: (_ctx, client) =>
          getOAuthResourceUrl(
            context,
            getOAuthResourceOfClient(context, client.clientId),
          ).href,
        useGrantedResource: () => true,
        getResourceServerInfo: async (_ctx, requestedResource, client) => {
          // Each client has one resource
          const resource = getOAuthResourceOfClient(context, client.clientId);
          const audience = getOAuthResourceUrl(context, resource).href;
          if (requestedResource !== audience) throw new errors.InvalidTarget();
          if (await isResourceTurnedOff(resource))
            throw new TemporarilyUnavailable();

          return {
            scope: getOAuthResourceScope(resource),
            audience,
            accessTokenFormat: "jwt",
            accessTokenTTL: ACCESS_TOKEN_LIFETIME_IN_SECONDS,
            jwt: { sign: { alg: SIGNING_KEY_ALGORITHM } },
          };
        },
      },
      revocation: { enabled: true },
      // These pages accept each password
      devInteractions: { enabled: false },
      dPoP: { enabled: false },
      pushedAuthorizationRequests: { enabled: false },
      rpInitiatedLogout: { enabled: false },
      userinfo: { enabled: false },
    },
  } as Configuration);

  // `createServer()` sets the header `X-Forwarded-Proto` itself
  provider.proxy = true;
  stopRedirectOfErrors(provider);
  provider.on("server_error", (_ctx, error) => {
    context.log.error("The OAuth library failed", { error });
  });
  const logRefusal = (
    { oidc }: ProviderContext,
    error: errors.OIDCProviderError,
  ) => {
    context.log.info("Refused an OAuth request", {
      route: oidc.route,
      clientId: oidc.client?.clientId,
      errorCode: error.error,
      description: error.error_description,
      detail: error.error_detail,
    });
  };
  provider.on("authorization.error", logRefusal);
  provider.on("grant.error", logRefusal);

  return provider;
};
