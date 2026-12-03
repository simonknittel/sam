"use client";

import Note from "@/modules/common/components/Note";
import { SkeletonTile } from "@/modules/common/components/SkeletonTile";
import { useStoredValue } from "@/modules/common/utils/useStoredValue";
import { SharingPopoverLink } from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverLink";
import { DESKTOP_COMPANION_LOCATION } from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverTab";
import { api, type RouterOutputs } from "@/trpc/react";
import {
  DEFAULT_AUEC_WALLET_RANGE_PRESET,
  getLiveWindowStart,
  type AuecWalletRangePreset,
} from "@sam-monorepo/domain";
import { useQueryStates } from "nuqs";
import { useEffect, useEffectEvent, useState } from "react";
import {
  findListedOwner,
  getOwnerAccess,
  getOwnerDisplayName,
  OwnerAccess,
  type WalletOwners,
} from "../utils/walletOwners";
import {
  LIVE_GAME_ENVIRONMENT,
  resolveWalletRange,
} from "../utils/walletRange";
import {
  parseGameEnvironmentParameter,
  PatchesParameter,
  walletSearchParams,
  type WalletSearchParams,
} from "../utils/walletSearchParams";
import { QueryErrorNote } from "./QueryErrorNote";
import { WalletLogList } from "./WalletLogList";
import { WalletOverview } from "./WalletOverview";
import { WalletToolbar } from "./WalletToolbar";

const NO_GAME_ENVIRONMENTS: readonly (string | null)[] = [];

const NO_PATCHES: readonly never[] = [];

type WalletPatch =
  RouterOutputs["auecWallet"]["listPatches"]["patches"][number];

/**
 * The requested game environment if the owner has rows in it, else LIVE,
 * else the first one. Without rows LIVE, thus the log list shows the LIVE
 * entries.
 *
 * @param requested Undefined: no request
 */
const selectGameEnvironment = (
  gameEnvironments: readonly (string | null)[],
  requested: string | null | undefined,
) => {
  if (requested !== undefined && gameEnvironments.includes(requested))
    return requested;

  const [firstGameEnvironment] = gameEnvironments;
  if (
    firstGameEnvironment === undefined ||
    gameEnvironments.includes(LIVE_GAME_ENVIRONMENT)
  )
    return LIVE_GAME_ENVIRONMENT;

  return firstGameEnvironment;
};

interface Props {
  readonly owners: WalletOwners;
  /** All releases of the LIVE patches */
  readonly patches: readonly WalletPatch[];
}

/**
 * The toolbar, the balance and the log list of the selected citizen. It
 * reads when it opens, when the selection changes, when the tab becomes
 * visible again and on the button. It has no realtime updates.
 */
export const WalletView = ({ owners, patches }: Props) => {
  const [searchParams, setSearchParams] = useQueryStates(walletSearchParams);
  /** The ranges that end now end at this time, thus a render reads nothing */
  const [readAt, setReadAt] = useState(() => new Date());
  const [isStoredPatchesVisible, setIsStoredPatchesVisible] = useStoredValue(
    "auec_wallet_show_patches",
    true,
  );
  const isPatchesVisible =
    searchParams.patches !== PatchesParameter.Hidden && isStoredPatchesVisible;
  const utils = api.useUtils();

  const ownerCitizenId = searchParams.citizen ?? owners.viewer.id;
  const isOwnWallet = ownerCitizenId === owners.viewer.id;
  const owner = findListedOwner(owners, ownerCitizenId);

  const gameEnvironmentsQuery = api.auecWallet.listGameEnvironments.useQuery(
    { owner_citizen_id: ownerCitizenId },
    { enabled: owner !== undefined, retry: false },
  );
  const gameEnvironments =
    gameEnvironmentsQuery.data?.gameEnvironments ?? NO_GAME_ENVIRONMENTS;
  const gameEnvironment = selectGameEnvironment(
    gameEnvironments,
    parseGameEnvironmentParameter(searchParams.environment),
  );
  const isLive = gameEnvironment === LIVE_GAME_ENVIRONMENT;

  const livePatches = isLive ? patches : NO_PATCHES;
  const range = resolveWalletRange(
    {
      preset: searchParams.range,
      days: { from: searchParams.from, to: searchParams.to },
      zoom: {
        start: searchParams.zoom_start ?? undefined,
        end: searchParams.zoom_end ?? undefined,
      },
    },
    readAt,
    livePatches,
  );

  /** A change of the selection reads again, also of a range that ends now */
  const changeSelection = (values: Partial<WalletSearchParams>) => {
    setReadAt(new Date());
    void setSearchParams(values);
  };

  const changePatchesVisible = (isVisible: boolean) => {
    setIsStoredPatchesVisible(isVisible);
    void setSearchParams({
      patches: isVisible ? null : PatchesParameter.Hidden,
    });
  };

  /** A copy of the URL also shows the own wallet to a different viewer */
  useEffect(() => {
    if (searchParams.citizen === null)
      void setSearchParams({ citizen: owners.viewer.id });
  }, [owners.viewer.id, searchParams.citizen, setSearchParams]);

  /** A copy of the URL also hides the patches that the stored choice hides */
  useEffect(() => {
    if (!isStoredPatchesVisible && searchParams.patches === null)
      void setSearchParams({ patches: PatchesParameter.Hidden });
  }, [isStoredPatchesVisible, searchParams.patches, setSearchParams]);

  const refresh = () => {
    setReadAt(new Date());
    void utils.auecWallet.listOwners.invalidate();
    void utils.auecWallet.listGameEnvironments.invalidate();
    void utils.auecWallet.listPatches.invalidate();
    // A range that ends now gets a new end, thus its reads start anyway
    if (range.end.getTime() !== readAt.getTime()) {
      void utils.auecWallet.readBalance.invalidate();
      void utils.auecWallet.readLogEntries.invalidate();
    }
  };

  const refreshWhenVisible = useEffectEvent(() => {
    if (document.visibilityState === "visible") refresh();
  });

  useEffect(() => {
    const handleVisibilityChange = () => refreshWhenVisible();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  const renderBalance = (ownerName: string, access: OwnerAccess) => {
    if (gameEnvironmentsQuery.isPending)
      return <SkeletonTile className="h-96" />;

    if (gameEnvironmentsQuery.isError)
      return (
        <QueryErrorNote
          error={gameEnvironmentsQuery.error}
          fallbackText="Das aUEC Wallet konnte nicht geladen werden."
          onRetry={() => void gameEnvironmentsQuery.refetch()}
        />
      );

    if (gameEnvironments.length <= 0)
      return (
        <p className="rounded-primary border border-dashed border-white/10 p-8 text-center text-sm text-white/60">
          {isOwnWallet ? (
            <>
              Es gibt noch keinen Kontostand. Den überträgt der{" "}
              <SharingPopoverLink location={DESKTOP_COMPANION_LOCATION}>
                Desktop Companion
              </SharingPopoverLink>
              , während du spielst.
            </>
          ) : (
            `Von ${ownerName} gibt es keinen Kontostand.`
          )}
        </p>
      );

    return (
      <WalletOverview
        ownerCitizenId={ownerCitizenId}
        gameEnvironment={gameEnvironment}
        range={range}
        readAt={readAt}
        visibleUntil={
          access === OwnerAccess.HistoryOnly
            ? getLiveWindowStart(readAt)
            : readAt
        }
        patches={isPatchesVisible ? livePatches : NO_PATCHES}
        onZoom={({ start, end }) =>
          changeSelection({ zoom_start: start, zoom_end: end })
        }
        onResetZoom={() =>
          changeSelection({ zoom_start: null, zoom_end: null })
        }
      />
    );
  };

  const renderContent = () => {
    if (!owner)
      return (
        <Note
          type="info"
          message="Den Kontostand dieses Citizens kannst du nicht sehen."
        />
      );

    const ownerName = getOwnerDisplayName(owner.citizen);
    const access = getOwnerAccess(owner);

    return (
      <>
        {renderBalance(ownerName, access)}

        {gameEnvironmentsQuery.isSuccess && (
          <WalletLogList
            input={{
              owner_citizen_id: ownerCitizenId,
              game_environment: gameEnvironment,
              start: range.start,
              end: range.end,
            }}
            isOwnWallet={isOwnWallet}
            hasLogEntriesAccess={owner.hasLogEntriesAccess}
          />
        )}
      </>
    );
  };

  return (
    <div className="flex flex-col gap-0.5">
      <WalletToolbar
        owners={owners}
        ownerCitizenId={ownerCitizenId}
        onOwnerChange={(citizenId) =>
          changeSelection({
            citizen: citizenId,
            environment: null,
          })
        }
        gameEnvironments={gameEnvironments}
        gameEnvironment={gameEnvironment}
        onGameEnvironmentChange={(parameter) =>
          changeSelection({ environment: parameter })
        }
        range={range}
        isCurrentPatchAvailable={livePatches.some(
          ({ releasedAt }) => releasedAt <= readAt,
        )}
        onPreset={(preset: AuecWalletRangePreset) =>
          changeSelection({
            range: preset === DEFAULT_AUEC_WALLET_RANGE_PRESET ? null : preset,
            from: null,
            to: null,
            zoom_start: null,
            zoom_end: null,
          })
        }
        onDays={({ from, to }) =>
          changeSelection({ from, to, zoom_start: null, zoom_end: null })
        }
        isPatchesVisible={
          isLive && gameEnvironments.length > 0 ? isPatchesVisible : null
        }
        onPatchesVisibleChange={changePatchesVisible}
        onRefresh={refresh}
      />

      {renderContent()}
    </div>
  );
};
