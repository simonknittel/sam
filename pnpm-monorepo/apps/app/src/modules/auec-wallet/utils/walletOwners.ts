import { findListedOwner } from "@/modules/remote-control-program/utils/listedOwners";
import type { RouterOutputs } from "@/trpc/react";
import { LIVE_WINDOW_HOURS } from "@sam-monorepo/domain";

export type WalletOwners = RouterOutputs["auecWallet"]["listOwners"];

export type WalletOwner = WalletOwners["owners"][number];

/**
 * The part of the wallet of an owner that the grants give to the viewer. The
 * aUEC Wallet tells only this, not which grants the owner gave.
 */
export enum OwnerAccess {
  /** The own wallet, or a live grant and a history grant */
  Full = "full",
  /** Only a live grant: only the live window */
  LiveOnly = "live_only",
  /** Only a history grant: all data except the live window */
  HistoryOnly = "history_only",
}

export const getOwnerAccess = ({
  hasLiveAccess,
  hasHistoryAccess,
}: Pick<WalletOwner, "hasLiveAccess" | "hasHistoryAccess">) => {
  if (hasLiveAccess && !hasHistoryAccess) return OwnerAccess.LiveOnly;
  if (!hasLiveAccess && hasHistoryAccess) return OwnerAccess.HistoryOnly;
  return OwnerAccess.Full;
};

/** The text of an owner in the selection, with the part of the wallet */
export const getOwnerLabel = (owner: WalletOwner, name: string) => {
  const access = getOwnerAccess(owner);

  switch (access) {
    case OwnerAccess.Full:
      return name;

    case OwnerAccess.LiveOnly:
      return `${name} (nur die letzten ${LIVE_WINDOW_HOURS} Stunden)`;

    case OwnerAccess.HistoryOnly:
      return `${name} (ohne die letzten ${LIVE_WINDOW_HOURS} Stunden)`;

    default:
      throw new Error(`Unknown owner access: ${access satisfies never}`);
  }
};

/** The viewer has the full own wallet (see `findListedOwner()`) */
export const findWalletOwner = (owners: WalletOwners, citizenId: string) =>
  findListedOwner(owners, citizenId, {
    citizen: owners.viewer,
    hasLiveAccess: true,
    hasHistoryAccess: true,
    hasLogEntriesAccess: true,
  });
