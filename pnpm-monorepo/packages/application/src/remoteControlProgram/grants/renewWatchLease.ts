import type { Prisma } from "@sam-monorepo/database/client";
import {
  CapabilityId,
  lockCitizen,
  MAXIMUM_WATCHED_OWNERS,
  runtimeIdSchema,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { ConflictError } from "../../errors.js";
import { idSchema } from "../../pagination.js";
import { withSpan } from "../../withSpan.js";
import { requireRemoteControlProgramUse } from "../access/remoteControlProgramPermissions.js";
import { ShareGrantErrorMessage } from "./shareGrantErrors.js";
import { signalWatchLeaseChange } from "./signalWatchLeaseChange.js";
import {
  MAXIMUM_WATCH_LEASES_PER_VIEWER,
  WATCH_LEASE_MILLISECONDS,
  WATCH_LEASE_OVERDUE_MILLISECONDS,
  WATCH_LEASE_RENEWAL_INTERVAL_MILLISECONDS,
  type WatchLease,
  type WatchLeases,
} from "./watchLease.js";

export const renewWatchLeaseInputSchema = z.object({
  /**
   * A random id that the consumer makes when it opens and keeps while it is
   * open. The same format as the id of a runtime: a UUID in lowercase letters.
   */
  consumer_id: runtimeIdSchema,
  capability_id: z.enum(CapabilityId),
  owner_citizen_ids: z
    .array(idSchema)
    .max(MAXIMUM_WATCHED_OWNERS)
    .default([])
    .describe(
      "The owners that the consumer watches. Empty: all owners that the viewer can read. The list gives no access.",
    ),
});

export type RenewWatchLeaseInput = z.output<typeof renewWatchLeaseInputSchema>;

export interface RenewWatchLeasesInput {
  readonly consumerId: string;
  readonly capabilityIds: readonly CapabilityId[];
  /** Empty: all owners that the viewer can read */
  readonly ownerCitizenIds: readonly string[];
  /**
   * The interval of the updates in the live lane (`LIVE_UPDATE_INTERVALS`).
   * Null for a feed: it has no live lane. Never an input of the browser.
   */
  readonly updateIntervalMilliseconds: number | null;
}

/**
 * The leases whose owners cover the owners of the renewal. An empty list
 * covers all owners.
 */
const createCoveringLeaseWhere = (
  ownerCitizenIds: readonly string[],
): Prisma.RemoteControlProgramWatchLeaseWhereInput =>
  ownerCitizenIds.length === 0
    ? { ownerIds: { isEmpty: true } }
    : {
        OR: [
          { ownerIds: { isEmpty: true } },
          { ownerIds: { hasEvery: [...ownerCitizenIds] } },
        ],
      };

/**
 * Registers or renews the watch leases of one consumer of the actor (the
 * viewer), one lease for each capability: the relay sends new entries of the
 * owners to the private channel of the viewer until `WatchLeases.expiresAt`.
 * Each consumer has its own leases, thus the end of one consumer does not
 * stop the delivery to the others. A lease gives no access: the relay checks
 * the access at each delivery (`findWatchingViewers()`). A lease also records
 * whether admin mode was on at the last renewal.
 *
 * The usual renewal is one update: the consumer has a valid lease for each
 * capability with the same interval, and its owners cover the owners of the
 * renewal. Only a new, an expired, a wider or a changed lease needs the
 * transaction with the lock of the viewer, which checks the limit of the
 * leases and deletes the expired leases of the viewer for the capabilities.
 * After it, the use case tells the relay service about the leases of states
 * (`signalWatchLeaseChange()`).
 *
 * Register the leases before the first read of the snapshot, thus no feed
 * entry falls between the snapshot and the first delivery.
 *
 * The consumer checks its own permission before the renewal, thus a removed
 * permission of the consumer stops the delivery when the lease expires.
 *
 * @throws ForbiddenError without a citizen or `remoteControlProgram;use`, or
 * for an admin who assumes the user (`RemoteControlProgramErrorMessage`)
 * @throws ConflictError for a new lease when the viewer has
 * `MAXIMUM_WATCH_LEASES_PER_VIEWER` other leases of open consumers for its
 * capability (`ShareGrantErrorMessage.TooManyWatchLeases`)
 */
export const renewWatchLeases = (
  context: ApplicationContext,
  actor: Actor,
  input: RenewWatchLeasesInput,
): Promise<WatchLeases> =>
  withSpan(context, "renewWatchLeases", async (span) => {
    const citizen = requireRemoteControlProgramUse(actor);

    const now = context.now();
    const capabilityIds = [...new Set(input.capabilityIds)];
    const ownerCitizenIds = [...new Set(input.ownerCitizenIds)];
    const expiresAt = new Date(now.getTime() + WATCH_LEASE_MILLISECONDS);
    const renewedFields = {
      ownerIds: ownerCitizenIds,
      updateIntervalMilliseconds: input.updateIntervalMilliseconds,
      expiresAt,
      renewedWithAdminModeAt: actor.adminMode ? now : null,
    };
    const viewerLeasesWhere = {
      viewerId: citizen.id,
      capabilityId: { in: capabilityIds },
    };
    const consumerLeasesWhere = {
      ...viewerLeasesWhere,
      consumerId: input.consumerId,
    };

    const { count: continuousLeaseCount } =
      await context.prisma.remoteControlProgramWatchLease.updateMany({
        where: {
          AND: [
            consumerLeasesWhere,
            {
              expiresAt: { gt: now },
              updateIntervalMilliseconds: input.updateIntervalMilliseconds,
            },
            createCoveringLeaseWhere(ownerCitizenIds),
          ],
        },
        data: renewedFields,
      });
    const isContinuous = continuousLeaseCount === capabilityIds.length;
    span.setAttribute(
      "remote_control_program.is_continuous_watch_lease",
      isContinuous,
    );

    if (!isContinuous) {
      await context.prisma.$transaction(async (transaction) => {
        // Two parallel new leases of one viewer wait for each other, thus they cannot both pass the limit
        await lockCitizen(transaction, citizen.id);

        await transaction.remoteControlProgramWatchLease.deleteMany({
          where: { ...viewerLeasesWhere, expiresAt: { lte: now } },
        });

        const leasesByCapabilityId = Map.groupBy(
          await transaction.remoteControlProgramWatchLease.findMany({
            where: viewerLeasesWhere,
            select: {
              id: true,
              capabilityId: true,
              consumerId: true,
              expiresAt: true,
            },
          }),
          (lease) => lease.capabilityId,
        );
        const newCapabilityIds = capabilityIds.filter(
          (capabilityId) =>
            !leasesByCapabilityId
              .get(capabilityId)
              ?.some(({ consumerId }) => consumerId === input.consumerId),
        );
        const leasesAtLimit = newCapabilityIds
          .map((capabilityId) => leasesByCapabilityId.get(capabilityId) ?? [])
          .filter(({ length }) => length >= MAXIMUM_WATCH_LEASES_PER_VIEWER);
        if (leasesAtLimit.length > 0) {
          const overdueExpiry =
            expiresAt.getTime() - WATCH_LEASE_OVERDUE_MILLISECONDS;
          const overdueLeases = leasesAtLimit.map((leases) =>
            leases.filter((lease) => lease.expiresAt.getTime() < overdueExpiry),
          );
          if (overdueLeases.some(({ length }) => length === 0))
            throw new ConflictError(ShareGrantErrorMessage.TooManyWatchLeases);

          await transaction.remoteControlProgramWatchLease.deleteMany({
            where: { id: { in: overdueLeases.flat().map(({ id }) => id) } },
          });
        }

        await transaction.remoteControlProgramWatchLease.updateMany({
          where: consumerLeasesWhere,
          data: renewedFields,
        });
        if (newCapabilityIds.length > 0)
          await transaction.remoteControlProgramWatchLease.createMany({
            data: newCapabilityIds.map((capabilityId) => ({
              viewerId: citizen.id,
              capabilityId,
              consumerId: input.consumerId,
              ...renewedFields,
            })),
          });
      });
      await signalWatchLeaseChange(context, citizen.id, capabilityIds);
    }

    return {
      consumerId: input.consumerId,
      capabilityIds,
      ownerCitizenIds,
      expiresAt,
      renewalIntervalMilliseconds: WATCH_LEASE_RENEWAL_INTERVAL_MILLISECONDS,
      isContinuous,
    };
  });

/**
 * The watch lease of one consumer for one capability, for example for the
 * Log Analyzer (see `renewWatchLeases()`)
 *
 * @throws The errors of `renewWatchLeases()`
 */
export const renewWatchLease = async (
  context: ApplicationContext,
  actor: Actor,
  input: RenewWatchLeaseInput,
): Promise<WatchLease> => {
  const leases = await renewWatchLeases(context, actor, {
    consumerId: input.consumer_id,
    capabilityIds: [input.capability_id],
    ownerCitizenIds: input.owner_citizen_ids,
    updateIntervalMilliseconds: null,
  });

  return {
    consumerId: leases.consumerId,
    capabilityId: input.capability_id,
    ownerCitizenIds: leases.ownerCitizenIds,
    expiresAt: leases.expiresAt,
    renewalIntervalMilliseconds: leases.renewalIntervalMilliseconds,
    isContinuous: leases.isContinuous,
  };
};
