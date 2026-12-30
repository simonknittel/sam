import { REMOTE_CONTROL_PROGRAM_SCOPE } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import { toDesktopCompanionActor } from "./appLogin.js";
import { AUTHORIZATION_CODE_LIFETIME_IN_MILLISECONDS } from "./constants.js";
import { createGrant } from "./createGrant.js";
import {
  DESKTOP_COMPANION_CLIENT_NAME,
  getDesktopCompanionClientId,
} from "./desktopCompanionClient.js";
import { createOpaqueToken, hashOpaqueToken } from "./secrets.js";
import type { ValidAuthorizationRequest } from "./validateAuthorizationRequest.js";

export interface CreateGrantWithAuthorizationCodeInput extends Pick<
  ValidAuthorizationRequest,
  "redirectUri" | "codeChallenge"
> {
  readonly userAgent: string | null;
}

export interface CreateGrantWithAuthorizationCodeOutput {
  /** Give it only to the redirect URI. Never log it. */
  readonly code: string;
}

/**
 * The consent for the desktop companion. A grant without its code goes away
 * with the nightly cleanup.
 *
 * @throws ForbiddenError without the clearance or `remoteControlProgram;use`
 */
export const createGrantWithAuthorizationCode = (
  context: ApplicationContext,
  actor: Actor,
  {
    redirectUri,
    codeChallenge,
    userAgent,
  }: CreateGrantWithAuthorizationCodeInput,
): Promise<CreateGrantWithAuthorizationCodeOutput> =>
  withSpan(context, "createGrantWithAuthorizationCode", async () => {
    const clientId = getDesktopCompanionClientId(context);
    const { grantId } = await createGrant(
      context,
      toDesktopCompanionActor(actor),
      {
        clientId,
        clientName: DESKTOP_COMPANION_CLIENT_NAME,
        redirectUri,
        customName: null,
        disabledToolNames: [],
        disabledToolGroups: [],
        userAgent,
      },
    );

    const code = createOpaqueToken();
    await context.prisma.oAuthAuthorizationCode.create({
      data: {
        codeHash: hashOpaqueToken(code),
        clientId,
        redirectUri,
        codeChallenge,
        scope: REMOTE_CONTROL_PROGRAM_SCOPE,
        resource: context.urls.remoteControlProgramResourceUrl.href,
        userId: actor.userId,
        grantId,
        expiresAt: new Date(
          context.now().getTime() + AUTHORIZATION_CODE_LIFETIME_IN_MILLISECONDS,
        ),
      },
      select: { id: true },
    });

    return { code };
  });
