import { CapabilityId, type PermissionSet } from "@sam-monorepo/domain";
import type { Actor, ActorCitizen } from "../../actor.js";
import { ForbiddenError } from "../../errors.js";
import { RemoteControlProgramErrorMessage } from "./remoteControlProgramErrors.js";

/**
 * The permissions of the Remote Control Program (decision 24). Admin mode
 * replaces them, like all permissions of SAM, but it never replaces a grant
 * (decision 4). The relay service has no session: it gets the admin mode from
 * the connection token and from the watch leases. Thus it applies the same
 * rule as the app, but the end of admin mode reaches it later (see
 * `authenticateRuntimeConnection()` and `findWatchingViewers()`).
 */

/**
 * The permission of the consumer of each capability. The Log Analyzer reads
 * `log_entries`. The lineup status reads the states: the lineup has no
 * permission of its own for them, because each viewer of the lineup can read
 * the event (see "Lineup status" of `docs/remote-control-program/README.md`).
 */
const CONSUMER_PERMISSION_SETS: Readonly<
  Record<CapabilityId, PermissionSet | null>
> = {
  [CapabilityId.LogEntries]: { resource: "logAnalyzer", operation: "read" },
  [CapabilityId.PlayerVitals]: null,
  [CapabilityId.ShipStatus]: null,
  [CapabilityId.WalletBalance]: null,
};

export const hasRemoteControlProgramUse = (
  actor: Pick<Actor, "authorize">,
): boolean => actor.authorize("remoteControlProgram", "use");

/** Whether the actor has the permission of the consumer of the capability */
export const hasConsumerPermission = (
  actor: Pick<Actor, "authorize">,
  capabilityId: CapabilityId,
): boolean => {
  // Null for a capability whose consumer has no permission of its own
  const consumerPermissionSet = CONSUMER_PERMISSION_SETS[capabilityId];

  return (
    consumerPermissionSet === null ||
    actor.authorize(
      consumerPermissionSet.resource,
      consumerPermissionSet.operation,
    )
  );
};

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
