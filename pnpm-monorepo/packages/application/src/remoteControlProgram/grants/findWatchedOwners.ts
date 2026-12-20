import type { CapabilityId } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../../context.js";

export interface FindWatchedOwnersInput {
  readonly viewerCitizenId: string;
  /** For example all capabilities of the kind "state" */
  readonly capabilityIds: readonly CapabilityId[];
  /** The candidates, for example the owners with a connection */
  readonly ownerCitizenIds: readonly string[];
}

/**
 * The candidates that the viewer watches now: a valid watch lease for one of
 * the capabilities watches all owners or this owner. It does not check the
 * access (see `findWatchingViewers()`). The relay service calls it after
 * `signalWatchLeaseChange()`, without a session.
 */
export const findWatchedOwners = async (
  context: Pick<ApplicationContext, "prisma" | "now">,
  { viewerCitizenId, capabilityIds, ownerCitizenIds }: FindWatchedOwnersInput,
): Promise<string[]> => {
  if (ownerCitizenIds.length === 0) return [];

  const leases = await context.prisma.remoteControlProgramWatchLease.findMany({
    where: {
      viewerId: viewerCitizenId,
      capabilityId: { in: [...capabilityIds] },
      expiresAt: { gt: context.now() },
    },
    select: { ownerIds: true },
  });
  if (leases.some(({ ownerIds }) => ownerIds.length === 0))
    return [...ownerCitizenIds];

  const watchedOwnerIds = new Set(leases.flatMap(({ ownerIds }) => ownerIds));
  return ownerCitizenIds.filter((ownerCitizenId) =>
    watchedOwnerIds.has(ownerCitizenId),
  );
};
