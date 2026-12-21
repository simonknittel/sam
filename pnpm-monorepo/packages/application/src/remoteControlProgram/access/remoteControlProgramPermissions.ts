import type { Actor, ActorCitizen } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { ForbiddenError } from "../../errors.js";
import { RemoteControlProgramErrorMessage } from "./remoteControlProgramErrors.js";

/**
 * The permission of the Remote Control Program (decision 24). The consumers
 * check their own permissions, for example `logAnalyzer;read`. Admin mode
 * replaces the permissions, like all permissions of SAM, but it never
 * replaces a grant (decision 4). The relay service has no session: it gets the admin mode from
 * the connection token and from the watch leases. Thus it applies the same
 * rule as the app, but the end of admin mode reaches it later (see
 * `authenticateRuntimeConnection()` and `findWatchingViewers()`).
 */

export const hasRemoteControlProgramUse = (
  actor: Pick<Actor, "authorize">,
): boolean => actor.authorize("remoteControlProgram", "use");

/**
 * Whether the actor can use the Remote Control Program: a citizen and
 * `remoteControlProgram;use` (or admin mode), and not an admin who assumes
 * the user. The gates of the app (the browser runtime, the sharing
 * popover) use it.
 */
export const canUseRemoteControlProgram = (actor: Actor): boolean =>
  actor.assumedByAdminId === null &&
  actor.citizen !== null &&
  hasRemoteControlProgramUse(actor);

/**
 * Gives the citizen of the actor, for the use cases that the owner can use
 * also without the permission, for example the revocation of an own grant.
 * An admin who assumes the user gets no access: the runtime of the admin
 * would upload the log of the admin as the data of the user, and the
 * grants and the reads of the user are personal (decision 4).
 *
 * @throws ForbiddenError for an admin who assumes the user
 * (`RemoteControlProgramErrorMessage.AssumedUser`) or without a citizen
 * (`RemoteControlProgramErrorMessage.CitizenMissing`)
 */
export const requireRemoteControlProgramCitizen = (
  actor: Actor,
): ActorCitizen => {
  if (actor.assumedByAdminId !== null)
    throw new ForbiddenError(RemoteControlProgramErrorMessage.AssumedUser);

  if (!actor.citizen)
    throw new ForbiddenError(RemoteControlProgramErrorMessage.CitizenMissing);

  return actor.citizen;
};

/**
 * Gives the citizen of the actor
 *
 * @throws ForbiddenError for the errors of
 * `requireRemoteControlProgramCitizen()`, or without
 * `remoteControlProgram;use` (`RemoteControlProgramErrorMessage.PermissionMissing`)
 */
export const requireRemoteControlProgramUse = (actor: Actor): ActorCitizen => {
  const citizen = requireRemoteControlProgramCitizen(actor);

  if (!hasRemoteControlProgramUse(actor))
    throw new ForbiddenError(
      RemoteControlProgramErrorMessage.PermissionMissing,
    );

  return citizen;
};

/**
 * `requireRemoteControlProgramUse()` for the uploads of the runtimes and the
 * own data: the switch of the full Remote Control Program must also be on
 *
 * @throws ForbiddenError for the errors of `requireRemoteControlProgramUse()`,
 * or when the switch is off (`RemoteControlProgramErrorMessage.ProgramTurnedOff`)
 */
export const requireRemoteControlProgramOn = async (
  context: Pick<ApplicationContext, "isRemoteControlProgramTurnedOff">,
  actor: Actor,
): Promise<ActorCitizen> => {
  const citizen = requireRemoteControlProgramUse(actor);

  if (await context.isRemoteControlProgramTurnedOff())
    throw new ForbiddenError(RemoteControlProgramErrorMessage.ProgramTurnedOff);

  return citizen;
};
