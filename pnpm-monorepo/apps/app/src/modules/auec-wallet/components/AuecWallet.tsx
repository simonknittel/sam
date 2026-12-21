"use client";

import { SkeletonTile } from "@/modules/common/components/SkeletonTile";
import { QueryErrorNote } from "@/modules/remote-control-program/components/QueryErrorNote";
import { api } from "@/trpc/react";
import { TimeRangePreset } from "@sam-monorepo/domain";
import { useQueryStates } from "nuqs";
import { walletSearchParams } from "../utils/walletSearchParams";
import { WalletView } from "./WalletView";

const NO_PATCHES: readonly never[] = [];

/**
 * The consumer app of the state `wallet_balance` (see "aUEC Wallet" of
 * `docs/architecture/remote-control-program/README.md`). It loads the citizens first.
 * "Aktueller Patch" also waits for the patches, because they give its range.
 */
export const AuecWallet = () => {
  const [{ range: rangePreset }] = useQueryStates(walletSearchParams);
  const ownersQuery = api.auecWallet.listOwners.useQuery(undefined, {
    retry: false,
  });
  const patchesQuery = api.auecWallet.listPatches.useQuery(undefined, {
    retry: false,
  });
  const isCurrentPatch = rangePreset === TimeRangePreset.CurrentPatch;

  if (ownersQuery.isPending || (isCurrentPatch && patchesQuery.isPending))
    return (
      <div className="flex flex-col gap-0.5">
        <SkeletonTile className="h-16" />
        <SkeletonTile className="h-96" />
      </div>
    );

  if (ownersQuery.isError)
    return (
      <QueryErrorNote
        error={ownersQuery.error}
        fallbackText="Das aUEC Wallet konnte nicht geladen werden."
        onRetry={() => void ownersQuery.refetch()}
      />
    );

  if (isCurrentPatch && patchesQuery.isError)
    return (
      <QueryErrorNote
        error={patchesQuery.error}
        fallbackText="Die Patches konnten nicht geladen werden."
        onRetry={() => void patchesQuery.refetch()}
      />
    );

  return (
    <WalletView
      owners={ownersQuery.data}
      patches={patchesQuery.data?.patches ?? NO_PATCHES}
    />
  );
};
