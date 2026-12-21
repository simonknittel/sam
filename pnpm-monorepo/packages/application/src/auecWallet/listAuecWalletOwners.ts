import { CapabilityId } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { CitizenReference } from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";
import { listOwnersOfViewer } from "../remoteControlProgram/index.js";

/**
 * An owner whose wallet balance the viewer can read now. The flags describe
 * the grants and give no access: each read filters the rows (decision 45 of
 * `docs/architecture/remote-control-program/README.md`). Only a live grant gives only the
 * last 8 hours, and only a history grant gives all data except the last 8
 * hours.
 */
export interface AuecWalletOwner {
  readonly citizen: CitizenReference;
  /** A valid live grant on `wallet_balance` */
  readonly hasLiveAccess: boolean;
  /** A valid history grant on `wallet_balance` */
  readonly hasHistoryAccess: boolean;
  /** A valid live grant or history grant on `log_entries` */
  readonly hasLogEntriesAccess: boolean;
}

export interface AuecWalletOwners {
  readonly viewer: CitizenReference;
  /** The other owners, sorted by the handle */
  readonly owners: AuecWalletOwner[];
  /** True when more owners share than the list contains */
  readonly hasMoreOwners: boolean;
}

/**
 * The viewer and the other owners whose wallet balance the viewer can read
 * now (see `listOwnersOfViewer()`)
 *
 * @throws ForbiddenError the errors of `listOwnersOfViewer()`
 */
export const listAuecWalletOwners = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<AuecWalletOwners> => {
  const { viewer, owners, hasMoreOwners } = await listOwnersOfViewer(
    context,
    actor,
    {
      capabilityIds: [CapabilityId.WalletBalance, CapabilityId.LogEntries],
      listingCapabilityIds: [CapabilityId.WalletBalance],
    },
  );

  return {
    viewer,
    owners: owners.flatMap(({ citizen, grantsByCapabilityId }) => {
      const walletGrants = grantsByCapabilityId.get(CapabilityId.WalletBalance);
      if (!walletGrants) return [];

      return [
        {
          citizen,
          hasLiveAccess: walletGrants.liveTimeRange !== null,
          hasHistoryAccess: walletGrants.hasHistory,
          hasLogEntriesAccess: grantsByCapabilityId.has(
            CapabilityId.LogEntries,
          ),
        },
      ];
    }),
    hasMoreOwners,
  };
};
