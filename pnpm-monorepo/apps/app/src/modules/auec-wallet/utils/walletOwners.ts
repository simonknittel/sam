import type { RouterOutputs } from "@/trpc/react";
import { getCitizenDisplayName } from "@sam-monorepo/domain";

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

export const getOwnerDisplayName = (citizen: WalletOwner["citizen"]) =>
  getCitizenDisplayName({ ...citizen, deletedAt: null });

/**
 * The listed owner of the citizen id: the viewer or an owner who shares the
 * balance with the viewer. Undefined for a different citizen, for example
 * from a link to a citizen who does not share any more.
 */
export const findListedOwner = (
  owners: WalletOwners,
  citizenId: string,
): WalletOwner | undefined => {
  if (citizenId === owners.viewer.id)
    return {
      citizen: owners.viewer,
      hasLiveAccess: true,
      hasHistoryAccess: true,
      hasLogEntriesAccess: true,
    };

  return owners.owners.find(({ citizen }) => citizen.id === citizenId);
};
