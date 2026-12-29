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
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { errors, type Provider } from "oidc-provider";
import * as z from "zod";
import {
  INTERACTION_LIFETIME_IN_SECONDS,
  type CookieNames,
  type CookieOptions,
} from "./cookies.js";
import { discordLoginSchema, type DiscordLogin } from "./discordLogin.js";
import { ConsentDecision, renderConsentPage } from "./pages/consentPage.js";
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

const MAXIMUM_FORM_LENGTH = 4 * 1024;

export interface InteractionRouteOptions {
  readonly context: ApplicationContext;
  readonly provider: Provider;
  readonly discordLogin: DiscordLogin;
  readonly discordUserClient: DiscordUserClient;
  readonly cookieNames: CookieNames;
  readonly cookieOptions: CookieOptions;
}

/** The library made both values from a valid request */
const interactionParametersSchema = z.object({
  client_id: z.string(),
  redirect_uri: z.string(),
});

const consentFormSchema = z.object({
  decision: z.enum(ConsentDecision),
  custom_name: grantCustomNameSchema.optional(),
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
    { raw }: FastifyRequest,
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
    { raw }: FastifyRequest,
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

  const getCookies = ({ raw }: FastifyRequest, reply: FastifyReply) =>
    provider.createContext(raw, reply.raw).cookies;

  const startDiscordLogin = async (
    request: FastifyRequest,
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
        done(null, Object.fromEntries(new URLSearchParams(String(body))));
      },
    );

    routes.get<{ Params: { uid: string } }>(
      getInteractionPath(":uid"),
      async (request, reply) => {
        const { uid } = request.params;
        const { interaction, clientId, redirectUri, resource } =
          await loadInteraction(request, reply, uid);
        if (interaction.prompt.name === "login")
          return startDiscordLogin(request, reply, uid);

        const userId = interaction.session?.accountId;
        if (!userId) throw new Error("The consent has no user");

        const { actor, refusal } = await loadOAuthAccess(context, {
          userId,
          resource,
        });
        if (refusal)
          return sendMessage(
            reply,
            403,
            createAccessRefusalMessage(refusal, resource, samUrl),
          );

        const client = await provider.Client.find(clientId);

        return sendPage(
          reply,
          200,
          renderConsentPage({
            action: getInteractionPath(uid),
            resource,
            clientName: client?.clientName ?? clientId,
            clientHost:
              resource === OAuthResource.Mcp ? new URL(clientId).host : null,
            redirectUri,
            userName: actor.citizen?.handle ?? "Unbekannt",
          }),
          redirectUri,
        );
      },
    );

    routes.post<{ Params: { uid: string } }>(
      getInteractionPath(":uid"),
      async (request, reply) => {
        const { interaction, clientId, redirectUri, resource } =
          await loadInteraction(request, reply, request.params.uid);
        const userId = interaction.session?.accountId;
        if (interaction.prompt.name !== "consent" || !userId)
          throw new errors.SessionNotFound("The interaction is not a consent");

        // A second click on the button
        if (interaction.result)
          return reply.redirect(interaction.returnTo, 303);

        const form = consentFormSchema.safeParse(request.body);
        if (!form.success)
          return reply.redirect(getInteractionPath(request.params.uid), 303);

        if (form.data.decision === ConsentDecision.Deny)
          return finishInteraction(
            request,
            reply,
            {
              error: "access_denied",
              error_description: "The user denied the access",
            },
            false,
          );

        const { actor, refusal } = await loadOAuthAccess(context, {
          userId,
          resource,
        });
        if (refusal)
          return sendMessage(
            reply,
            403,
            createAccessRefusalMessage(refusal, resource, samUrl),
          );

        const client = await provider.Client.find(clientId);
        const { grantId } = await createGrant(context, actor, {
          clientId,
          clientName: client?.clientName ?? clientId,
          redirectUri,
          customName: form.data.custom_name ?? null,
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
