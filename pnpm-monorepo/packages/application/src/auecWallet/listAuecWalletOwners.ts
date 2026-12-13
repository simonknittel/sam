import { CapabilityId } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { CitizenReference } from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";
import { ForbiddenError } from "../errors.js";
import {
  listSharingOwners,
  RemoteControlProgramErrorMessage,
} from "../remoteControlProgram/index.js";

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
 * now (see `listSharingOwners()`)
 *
 * @throws ForbiddenError the errors of `listSharingOwners()`
 */
export const listAuecWalletOwners = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<AuecWalletOwners> => {
  const [walletOwners, logEntryOwners] = await Promise.all([
    listSharingOwners(context, actor, {
      capability_id: CapabilityId.WalletBalance,
    }),
    listSharingOwners(context, actor, {
      capability_id: CapabilityId.LogEntries,
    }),
  ]);
  // `listSharingOwners()` refuses an actor without a citizen
  if (!actor.citizen)
    throw new ForbiddenError(RemoteControlProgramErrorMessage.CitizenMissing);

  const logEntryOwnerIds = new Set(
    logEntryOwners.owners.map(({ citizen }) => citizen.id),
  );

  return {
    viewer: { id: actor.citizen.id, handle: actor.citizen.handle },
    owners: walletOwners.owners.map(
      ({ citizen, liveTimeRange, hasHistory }) => ({
        citizen,
        hasLiveAccess: liveTimeRange !== null,
        hasHistoryAccess: hasHistory,
        hasLogEntriesAccess: logEntryOwnerIds.has(citizen.id),
      }),
    ),
    hasMoreOwners: walletOwners.hasMoreOwners,
  };
};
