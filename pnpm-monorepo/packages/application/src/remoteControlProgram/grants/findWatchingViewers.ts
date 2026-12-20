import {
  getVisibleTimeRanges,
  type CapabilityId,
  type VisibleTimeRange,
} from "@sam-monorepo/domain";
import type { ApplicationContext } from "../../context.js";
import { withSpan } from "../../withSpan.js";
import {
  loadReadAccessToOwner,
  type WatchingCitizen,
} from "../access/loadReadAccess.js";

export interface FindWatchingViewersInput {
  readonly ownerCitizenId: string;
  /** For example all capabilities of the kind "state" */
  readonly capabilityIds: readonly CapabilityId[];
}

export interface WatchingViewer {
  readonly viewerCitizenId: string;
  /**
   * Send the viewer only the data whose time of the observation is in these
   * ranges (`isInVisibleTimeRanges()` of the domain). They are the ranges at
   * the time of the lookup.
   */
  readonly visibleTimeRanges: readonly VisibleTimeRange[];
  /**
   * The smallest interval of the updates of the valid leases
   * (`LIVE_UPDATE_INTERVALS`): all consumers of a viewer share one channel.
   * Null when no lease has an interval.
   */
  readonly updateIntervalMilliseconds: number | null;
  /**
   * A valid lease has no interval: its consumer is of an app release that does
   * not know the changes of the states. The lease of a feed never has one.
   */
  readonly hasLeaseWithoutInterval: boolean;
}

/** One list for each capability of the input. Each viewer is in a list once. */
export type WatchingViewers = ReadonlyMap<
  CapabilityId,
  readonly WatchingViewer[]
>;

/**
 * The viewers that get the new entries of some capabilities of one owner,
 * for each capability: at least one valid watch lease of a consumer of the
 * viewer for the capability that watches all owners or this owner, and the
 * effective access now (`loadReadAccessToOwner()`: the Unleash flag,
 * `remoteControlProgram;use` or admin mode, the clearance, and the owner or a
 * valid grant). The consumer checks its own permission at each renewal of
 * its lease.
 * The owner is a viewer too, when the owner watches: the own entries from a
 * different runtime come through the relay.
 *
 * Admin mode counts while one lease of the viewer for the capability has
 * it, because all consumers of a viewer share one channel. Thus its end in
 * one browser applies when the last lease with admin mode expires or a
 * renewal clears it.
 *
 * The relay service calls it for the accepted uploads of an owner, without
 * a session. The use case keeps no cache (principle 5): one query for the
 * leases of all capabilities, then the queries of the access (see
 * `loadReadAccessToOwner()`). The relay service reuses a result for the
 * states for a short time (see `stateViewers.ts` of the relay service).
 */
export const findWatchingViewers = (
  context: ApplicationContext,
  { ownerCitizenId, capabilityIds }: FindWatchingViewersInput,
): Promise<WatchingViewers> =>
  withSpan(context, "findWatchingViewers", async (span) => {
    const uniqueCapabilityIds = Array.from(new Set(capabilityIds));
    const now = context.now();
    span.setAttribute(
      "remote_control_program.capability_ids",
      uniqueCapabilityIds,
    );

    const leases = await context.prisma.remoteControlProgramWatchLease.findMany(
      {
        where: {
          capabilityId: { in: uniqueCapabilityIds },
          expiresAt: { gt: now },
          OR: [
            { ownerIds: { isEmpty: true } },
            { ownerIds: { has: ownerCitizenId } },
          ],
        },
        select: {
          viewerId: true,
          capabilityId: true,
          renewedWithAdminModeAt: true,
          updateIntervalMilliseconds: true,
        },
      },
    );
    const leasesByCapabilityId = new Map(
      uniqueCapabilityIds.map((capabilityId) => [
        capabilityId,
        Map.groupBy(
          leases.filter((lease) => lease.capabilityId === capabilityId),
          (lease) => lease.viewerId,
        ),
      ]),
    );

    const accessByCapabilityId = await loadReadAccessToOwner(context, {
      ownerCitizenId,
      viewersByCapabilityId: new Map(
        Array.from(leasesByCapabilityId, ([capabilityId, leasesByViewerId]) => [
          capabilityId,
          Array.from(
            leasesByViewerId,
            ([citizenId, viewerLeases]): WatchingCitizen => ({
              citizenId,
              adminMode: viewerLeases.some(
                (lease) => lease.renewedWithAdminModeAt !== null,
              ),
            }),
          ),
        ]),
      ),
    });

    return new Map(
      Array.from(leasesByCapabilityId, ([capabilityId, leasesByViewerId]) => [
        capabilityId,
        Array.from(accessByCapabilityId.get(capabilityId) ?? []).flatMap(
          ([viewerCitizenId, access]): WatchingViewer[] => {
            if (!access.isGranted) return [];

            const viewerLeases = leasesByViewerId.get(viewerCitizenId) ?? [];
            const intervals = viewerLeases.flatMap(
              ({ updateIntervalMilliseconds }) =>
                updateIntervalMilliseconds ?? [],
            );
            return [
              {
                viewerCitizenId,
                visibleTimeRanges: getVisibleTimeRanges(access, now),
                updateIntervalMilliseconds:
                  intervals.length > 0 ? Math.min(...intervals) : null,
                hasLeaseWithoutInterval: intervals.length < viewerLeases.length,
              },
            ];
          },
        ),
      ]),
    );
  });
