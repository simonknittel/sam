import {
  ACCESS_CHANGED_EVENT_NAME,
  AuditEventType,
  CitizenRealtimeChannel,
  STATE_CAPABILITY_IDS,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { NotFoundError } from "../../errors.js";
import { idSchema } from "../../pagination.js";
import { withSpan } from "../../withSpan.js";
import { findGranteesOfGrant } from "../access/loadReadAccess.js";
import { requireRemoteControlProgramCitizen } from "../access/remoteControlProgramPermissions.js";
import { SHARE_GRANT_SOURCE_SELECT } from "../access/shareGrantSource.js";
import { ShareGrantErrorMessage } from "./shareGrantErrors.js";

export const revokeShareGrantInputSchema = z.object({
  grant_id: idSchema,
});

export type RevokeShareGrantInput = z.output<
  typeof revokeShareGrantInputSchema
>;

export interface RevokeShareGrantOutput {
  readonly id: string;
  readonly revokedAt: Date;
  /** False when the grant was already revoked: nothing changed */
  readonly isChanged: boolean;
}

/**
 * Sends `ACCESS_CHANGED_EVENT_NAME` to each viewer whose consumer of the
 * states watches the owner (a valid watch lease of the owner for a state
 * capability of the grant) and whom the grant named as a grantee at the time
 * of the revocation (`findGranteesOfGrant()`). Thus the event tells a viewer
 * only that an owner that the viewer watches revoked a grant to the viewer.
 * The consumers of the feeds do not listen to the event. A failure only
 * delays the removal of the values until the next snapshot of the consumer,
 * thus it does not fail the revocation.
 */
const signalAccessChange = async (
  context: ApplicationContext,
  grantId: string,
  ownerCitizenId: string,
  capabilityIds: readonly string[],
) => {
  const { realtime } = context;
  if (realtime === null) return;

  const stateCapabilityIds = STATE_CAPABILITY_IDS.filter((capabilityId) =>
    capabilityIds.includes(capabilityId),
  );
  if (stateCapabilityIds.length === 0) return;

  try {
    const leases = await context.prisma.remoteControlProgramWatchLease.findMany(
      {
        where: {
          capabilityId: { in: stateCapabilityIds },
          expiresAt: { gt: context.now() },
          viewerId: { not: ownerCitizenId },
          OR: [
            { ownerIds: { isEmpty: true } },
            { ownerIds: { has: ownerCitizenId } },
          ],
        },
        select: { viewerId: true },
        distinct: ["viewerId"],
      },
    );
    if (leases.length === 0) return;

    const grant = await context.prisma.shareGrant.findUniqueOrThrow({
      where: { id: grantId },
      select: SHARE_GRANT_SOURCE_SELECT,
    });
    const granteeIds = await findGranteesOfGrant(
      context,
      grant,
      leases.map(({ viewerId }) => viewerId),
    );
    if (granteeIds.length === 0) return;

    await realtime.publishToCitizens(
      granteeIds.map((citizenId) => ({
        channel: CitizenRealtimeChannel.RemoteControlProgram,
        citizenId,
        name: ACCESS_CHANGED_EVENT_NAME,
        data: {},
      })),
    );
  } catch (error) {
    // No ids of citizens
    context.log.error("Failed to signal the revocation of a grant", {
      error,
    });
  }
};

/**
 * The owner (the actor) revokes the own grant. Writes
 * `REMOTE_CONTROL_PROGRAM_SHARE_GRANT_REVOKED`. A second revocation changes
 * nothing and writes no event. It needs no permission: an owner who lost
 * `remoteControlProgram;use` can still stop the sharing.
 *
 * The data stops within seconds (principle 5): the loaders of the access
 * keep no cache, thus the next read and the next lookup of the viewers
 * (`findWatchingViewers()`) load the grants again. The watching grantees get
 * `ACCESS_CHANGED_EVENT_NAME`, thus their consumers of the states remove the
 * values at once.
 *
 * @throws ForbiddenError without a citizen, or for an admin who assumes the
 * user (`RemoteControlProgramErrorMessage`)
 * @throws NotFoundError when the actor has no grant with the id, also for the
 * grant of a different owner (`ShareGrantErrorMessage.GrantNotFound`)
 */
export const revokeShareGrant = (
  context: ApplicationContext,
  actor: Actor,
  input: RevokeShareGrantInput,
): Promise<RevokeShareGrantOutput> =>
  withSpan(context, "revokeShareGrant", async () => {
    const citizen = requireRemoteControlProgramCitizen(actor);
    const now = context.now();
    const ownGrantWhere = { id: input.grant_id, ownerId: citizen.id };

    // Only the first revocation matches `revokedAt: null`, also when two revocations run at the same time
    const [revokedGrant] = await context.prisma.shareGrant.updateManyAndReturn({
      where: { ...ownGrantWhere, revokedAt: null },
      data: { revokedAt: now, revokedById: citizen.id },
      select: { capabilityIds: true },
    });

    if (!revokedGrant) {
      const grant = await context.prisma.shareGrant.findFirst({
        where: ownGrantWhere,
        select: { revokedAt: true },
      });
      if (!grant?.revokedAt)
        throw new NotFoundError(ShareGrantErrorMessage.GrantNotFound);

      return {
        id: input.grant_id,
        revokedAt: grant.revokedAt,
        isChanged: false,
      };
    }

    await Promise.all([
      context.audit.create([
        {
          type: AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_REVOKED,
          data: { grantId: input.grant_id, ownerCitizenId: citizen.id },
          createdById: actor.userId,
        },
      ]),
      signalAccessChange(
        context,
        input.grant_id,
        citizen.id,
        revokedGrant.capabilityIds,
      ),
    ]);

    return { id: input.grant_id, revokedAt: now, isChanged: true };
  });
