import { grantCustomNameSchema } from "@sam-monorepo/api-contract";
import {
  createGrant,
  DiscordSignInOutcome,
  getOAuthResourceOfClient,
  loadOAuthAccess,
  OAuthResource,
  recordDiscordSignIn,
  signInWithDiscord,
  type ApplicationContext,
} from "@sam-monorepo/application";
import type { DiscordUserClient } from "@sam-monorepo/infrastructure";
import { listGrantToolGroups, type ToolCatalogGroup } from "@sam-monorepo/mcp";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { errors, type Provider } from "oidc-provider";
import * as z from "zod";
import {
  INTERACTION_LIFETIME_IN_SECONDS,
  type CookieNames,
  type CookieOptions,
} from "./cookies.js";
import { discordLoginSchema, type DiscordLogin } from "./discordLogin.js";
import {
  ConsentDecision,
  ConsentField,
  DESKTOP_COMPANION_CONSENT,
  renderConsentPage,
  renderMcpConsent,
} from "./pages/consentPage.js";
import { renderMessagePage, type Message } from "./pages/messagePage.js";
import {
  createAccessRefusalMessage,
  createCancelledMessage,
  createDiscordFailedMessage,
  createSignInRefusalMessage,
  createUnknownUserMessage,
  EXPIRED_MESSAGE,
  UNEXPECTED_ERROR_MESSAGE,
} from "./pages/messages.js";
import { createPageHeaders } from "./pages/page.js";
import { DISCORD_CALLBACK_PATH, getInteractionPath } from "./paths.js";

/** One field for each tool */
const MAXIMUM_FORM_LENGTH = 32 * 1024;

export interface InteractionRouteOptions {
  readonly context: ApplicationContext;
  readonly provider: Provider;
  readonly discordLogin: DiscordLogin;
  readonly discordUserClient: DiscordUserClient;
  readonly cookieNames: CookieNames;
  readonly cookieOptions: CookieOptions;
}

type InteractionRequest = FastifyRequest<{ Params: { uid: string } }>;

/** The library made both values from a valid request */
const interactionParametersSchema = z.object({
  client_id: z.string(),
  redirect_uri: z.string(),
});

const sendPage = (
  reply: FastifyReply,
  status: number,
  markup: string,
  redirectUri?: string,
) =>
  reply.code(status).headers(createPageHeaders({ redirectUri })).send(markup);

const sendMessage = (reply: FastifyReply, status: number, message: Message) =>
  sendPage(reply, status, renderMessagePage(message));

const getDisabledTools = (
  toolGroups: readonly ToolCatalogGroup[],
  form: URLSearchParams,
) => {
  const enabledGroups = new Set(form.getAll(ConsentField.EnabledGroups));
  const enabledTools = new Set(form.getAll(ConsentField.EnabledTools));

  return {
    disabledToolGroups: toolGroups
      .map(({ group }) => group)
      .filter((group) => !enabledGroups.has(group)),
    disabledToolNames: toolGroups
      .flatMap(({ tools }) => tools.map(({ name }) => name))
      .filter((name) => !enabledTools.has(name)),
  };
};

/**
 * The pages between the authorization request of a client and its answer: the
 * login with Discord, and then the consent. The signed cookie of the
 * interaction belongs to the browser, and the path has the same identifier,
 * thus a different site cannot send the form.
 */
export const registerInteractionRoutes = (
  server: FastifyInstance,
  {
    context,
    provider,
    discordLogin,
    discordUserClient,
    cookieNames,
    cookieOptions,
  }: InteractionRouteOptions,
) => {
  const samUrl = context.urls.baseUrl.href;

  /** @throws errors.SessionNotFound when the interaction is not of the browser */
  const loadInteraction = async (
    { raw }: Pick<FastifyRequest, "raw">,
    reply: FastifyReply,
    uid: string,
  ) => {
    const interaction = await provider.interactionDetails(raw, reply.raw);
    if (interaction.uid !== uid)
      throw new errors.SessionNotFound("A different interaction");

    const { client_id: clientId, redirect_uri: redirectUri } =
      interactionParametersSchema.parse(interaction.params);

    return {
      interaction,
      clientId,
      redirectUri,
      resource: getOAuthResourceOfClient(context, clientId),
    };
  };

  /** Continues the authorization request with the result */
  const finishInteraction = async (
    { raw }: Pick<FastifyRequest, "raw">,
    reply: FastifyReply,
    result: Parameters<Provider["interactionResult"]>[2],
    mergeWithLastSubmission: boolean,
  ) =>
    reply.redirect(
      await provider.interactionResult(raw, reply.raw, result, {
        mergeWithLastSubmission,
      }),
      303,
    );

  const getCookies = (
    { raw }: Pick<FastifyRequest, "raw">,
    reply: FastifyReply,
  ) => provider.createContext(raw, reply.raw).cookies;

  const startDiscordLogin = async (
    request: Pick<FastifyRequest, "raw">,
    reply: FastifyReply,
    interactionUid: string,
  ) => {
    const { url, pendingLogin } = await discordLogin.start(interactionUid);
    getCookies(request, reply).set(
      cookieNames.discordLogin,
      Buffer.from(JSON.stringify(pendingLogin)).toString("base64url"),
      { ...cookieOptions, maxAge: INTERACTION_LIFETIME_IN_SECONDS * 1000 },
    );

    return reply.redirect(url.href, 303);
  };

  /** Null without the login, for example after a second callback */
  const takePendingLogin = (request: FastifyRequest, reply: FastifyReply) => {
    const cookies = getCookies(request, reply);
    const value = cookies.get(cookieNames.discordLogin, { signed: true });
    if (!value) return null;

    cookies.set(cookieNames.discordLogin, null, cookieOptions);
    return discordLoginSchema.parse(
      JSON.parse(Buffer.from(value, "base64url").toString("utf8")),
    );
  };

  const handleError = async (
    error: unknown,
    request: FastifyRequest,
    reply: FastifyReply,
  ) => {
    if (error instanceof errors.SessionNotFound)
      return sendMessage(reply, 400, EXPIRED_MESSAGE);
    // A form that is not from the page
    if (error instanceof z.ZodError)
      return sendMessage(reply, 400, UNEXPECTED_ERROR_MESSAGE);

    context.log.error("An interaction failed", {
      route: request.routeOptions.url,
      error,
    });
    return sendMessage(reply, 500, UNEXPECTED_ERROR_MESSAGE);
  };

  server.register(async (routes) => {
    routes.setErrorHandler(handleError);
    routes.addContentTypeParser(
      "application/x-www-form-urlencoded",
      { parseAs: "string", bodyLimit: MAXIMUM_FORM_LENGTH },
      (_request, body, done) => {
        done(null, new URLSearchParams(String(body)));
      },
    );

    /** Null when the reply has the reason why the user cannot continue */
    const loadConsent = async (
      request: InteractionRequest,
      reply: FastifyReply,
    ) => {
      const { interaction, clientId, redirectUri, resource } =
        await loadInteraction(request, reply, request.params.uid);
      const userId = interaction.session?.accountId;
      if (interaction.prompt.name !== "consent" || !userId)
        throw new errors.SessionNotFound("The interaction is not a consent");

      const { actor, refusal } = await loadOAuthAccess(context, {
        userId,
        resource,
      });
      if (refusal) {
        await sendMessage(
          reply,
          403,
          createAccessRefusalMessage(refusal, resource, samUrl),
        );
        return null;
      }

      const client = await provider.Client.find(clientId);

      return {
        interaction,
        clientId,
        clientName: client?.clientName ?? clientId,
        redirectUri,
        actor,
        // Only an MCP client has tools
        toolGroups:
          resource === OAuthResource.Mcp
            ? listGrantToolGroups(actor, false)
            : null,
      };
    };
    routes.get(
      getInteractionPath(":uid"),
      async (request: InteractionRequest, reply) => {
        const { uid } = request.params;
        const { interaction } = await loadInteraction(request, reply, uid);
        if (interaction.prompt.name === "login")
          return startDiscordLogin(request, reply, uid);

        const consent = await loadConsent(request, reply);
        if (!consent) return reply;

        const { clientId, clientName, redirectUri, actor, toolGroups } =
          consent;
        return sendPage(
          reply,
          200,
          renderConsentPage({
            action: getInteractionPath(uid),
            clientName,
            clientHost: toolGroups && new URL(clientId).host,
            redirectUri,
            userName: actor.citizen?.handle ?? "Unbekannt",
            content: toolGroups
              ? renderMcpConsent(clientName, toolGroups)
              : DESKTOP_COMPANION_CONSENT,
          }),
          redirectUri,
        );
      },
    );

    routes.post(
      getInteractionPath(":uid"),
      async (request: InteractionRequest, reply) => {
        const consent = await loadConsent(request, reply);
        if (!consent) return reply;

        // A second click on the button
        const { interaction } = consent;
        if (interaction.result)
          return reply.redirect(interaction.returnTo, 303);

        const form = request.body as URLSearchParams;
        const decision = z
          .enum(ConsentDecision)
          .parse(form.get(ConsentField.Decision));
        if (decision === ConsentDecision.Deny)
          return finishInteraction(
            request,
            reply,
            {
              error: "access_denied",
              error_description: "The user denied the access",
            },
            false,
          );

        const { clientId, clientName, redirectUri, actor, toolGroups } =
          consent;
        const { grantId } = await createGrant(context, actor, {
          clientId,
          clientName,
          redirectUri,
          customName:
            grantCustomNameSchema.parse(
              form.get(ConsentField.CustomName) ?? "",
            ) || null,
          ...getDisabledTools(toolGroups ?? [], form),
          userAgent: request.headers["user-agent"] ?? null,
        });

        return finishInteraction(
          request,
          reply,
          { consent: { grantId } },
          true,
        );
      },
    );

    routes.get(DISCORD_CALLBACK_PATH, async (request, reply) => {
      const pendingLogin = takePendingLogin(request, reply);
      if (!pendingLogin)
        throw new errors.SessionNotFound("The browser has no login");

      const { interaction } = await loadInteraction(
        request,
        reply,
        pendingLogin.interactionUid,
      );
      const retryUrl = getInteractionPath(interaction.uid);
      const query = new URL(request.url, provider.issuer).searchParams;
      if (query.get("error") === "access_denied")
        return sendMessage(reply, 403, createCancelledMessage(retryUrl));

      let accessToken;
      let profile;
      try {
        accessToken = await discordLogin.finish(query.toString(), pendingLogin);
        profile = await discordUserClient.readProfile(accessToken);
      } catch (error) {
        context.log.warn("The login with Discord failed", { error });
        return sendMessage(reply, 502, createDiscordFailedMessage(retryUrl));
      }

      const discordUserId = profile.id;
      const signIn = await signInWithDiscord(context, {
        profile,
        readGuildMember: () =>
          discordUserClient.readGuildMember({ accessToken, discordUserId }),
      });
      switch (signIn.outcome) {
        case DiscordSignInOutcome.Refused:
          return sendMessage(
            reply,
            403,
            createSignInRefusalMessage(signIn.refusal, retryUrl),
          );

        case DiscordSignInOutcome.UnknownUser:
          return sendMessage(reply, 403, createUnknownUserMessage(samUrl));

        case DiscordSignInOutcome.KnownUser: {
          const { userId } = signIn;
          await recordDiscordSignIn(context, { userId, discordUserId });

          return finishInteraction(
            request,
            reply,
            { login: { accountId: userId, remember: false } },
            false,
          );
        }

        default:
          throw new Error(`Unknown sign-in: ${signIn satisfies never}`);
      }
    });
  });
};
