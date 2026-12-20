import {
  ACCESS_CHANGED_EVENT_NAME,
  CitizenRealtimeChannel,
  STATE_CAPABILITY_IDS,
} from "@sam-monorepo/domain";
import type { ApplicationContext } from "../../context.js";
import { findGranteesOfGrant } from "../access/loadReadAccess.js";
import { SHARE_GRANT_SOURCE_SELECT } from "../access/shareGrantSource.js";

/**
 * Sends `ACCESS_CHANGED_EVENT_NAME` to each viewer whose consumer of the
 * states watches the owner (a valid watch lease of the owner for a state
 * capability of the grant) and whom the grant names as a grantee at this time
 * (`findGranteesOfGrant()`). Thus the event tells a viewer only that an owner
 * that the viewer watches created or revoked a grant for the viewer. The
 * consumers of the feeds do not listen to the event. Does not throw: after a
 * failure, the next snapshot of the consumer shows the change.
 */
export const signalAccessChange = async (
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
    context.log.error("Failed to signal the change of a grant", {
      error,
    });
  }
};
