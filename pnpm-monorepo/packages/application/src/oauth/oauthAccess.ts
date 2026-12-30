import { isMissingTwoFactorAuthentication } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import { getEffectiveRolesOfCitizen } from "../auth/getEffectiveRolesOfCitizen.js";
import { createUserActor, USER_ACTOR_SELECT } from "../auth/userActor.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import { canUseOAuthResource, type OAuthResource } from "./resources.js";

/** In the order in which the user must solve them */
export enum OAuthAccessRefusal {
  /** Also a deleted user */
  UserBanned = "user_banned",
  EmailNotConfirmed = "email_not_confirmed",
  TwoFactorAuthenticationMissing = "two_factor_authentication_missing",
  ClearanceMissing = "clearance_missing",
  PermissionMissing = "permission_missing",
}

export type OAuthAccess =
  | { readonly actor: Actor; readonly refusal: null }
  | { readonly actor: null; readonly refusal: OAuthAccessRefusal };

const findRefusal = (actor: Actor, resource: OAuthResource) => {
  if (!actor.emailConfirmedAt) return OAuthAccessRefusal.EmailNotConfirmed;
  if (isMissingTwoFactorAuthentication(actor))
    return OAuthAccessRefusal.TwoFactorAuthenticationMissing;
  if (!actor.hasClearance()) return OAuthAccessRefusal.ClearanceMissing;
  if (!canUseOAuthResource(actor, resource))
    return OAuthAccessRefusal.PermissionMissing;

  return null;
};

/**
 * Whether the user can connect a client with the resource, or refresh its
 * tokens. The own roles count, not the admin mode. Without the access, a
 * refresh token stays unused: a role or the confirmation of the email address
 * can give the access back.
 */
export const loadOAuthAccess = (
  context: ApplicationContext,
  {
    userId,
    resource,
  }: {
    readonly userId: string;
    readonly resource: OAuthResource;
  },
): Promise<OAuthAccess> =>
  withSpan(context, "loadOAuthAccess", async () => {
    const user = await context.prisma.user.findUnique({
      where: { id: userId },
      select: {
        ...USER_ACTOR_SELECT,
        bannedAt: true,
        citizen: { select: { id: true, handle: true } },
      },
    });
    if (!user || user.bannedAt)
      return { actor: null, refusal: OAuthAccessRefusal.UserBanned };

    const actor = createUserActor({
      userId,
      user,
      citizen: user.citizen,
      effectiveRoles: user.citizen
        ? await getEffectiveRolesOfCitizen(context.prisma, user.citizen.id)
        : null,
      adminMode: false,
    });
    const refusal = findRefusal(actor, resource);

    return refusal ? { actor: null, refusal } : { actor, refusal: null };
  });
