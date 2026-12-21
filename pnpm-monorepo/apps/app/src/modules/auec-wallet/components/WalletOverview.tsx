"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import Note from "@/modules/common/components/Note";
import { SkeletonTile } from "@/modules/common/components/SkeletonTile";
import { QueryErrorNote } from "@/modules/remote-control-program/components/QueryErrorNote";
import { api } from "@/trpc/react";
import type { AuecWalletTimeRange } from "@sam-monorepo/domain";
import { keepPreviousData } from "@tanstack/react-query";
import clsx from "clsx";
import { FaMagnifyingGlassMinus } from "react-icons/fa6";
import { WalletRangeKind, type WalletRange } from "../utils/walletRange";
import { BalanceChart } from "./chart/BalanceChart";
import type { BalanceChartPatch } from "./chart/balanceChartPatches";
import { toBalanceChartPoints } from "./chart/balanceChartPoints";
import { WalletTiles } from "./WalletTiles";

const MINUTE_MILLISECONDS = 60 * 1000;

interface Props {
  readonly ownerCitizenId: string;
  readonly gameEnvironment: string | null;
  readonly range: WalletRange;
  /** The time of the read: the graph ends here at the latest */
  readonly readAt: Date;
  /**
   * The end of the data that the viewer can read. Earlier than `readAt` when
   * the grants hide the last hours.
   */
  readonly visibleUntil: Date;
  /** The patches to show */
  readonly patches: readonly BalanceChartPatch[];
  readonly onZoom: (range: AuecWalletTimeRange) => void;
  readonly onResetZoom: () => void;
}

/** The graph of the balance and the tiles with the sums */
export const WalletOverview = ({
  ownerCitizenId,
  gameEnvironment,
  range,
  readAt,
  visibleUntil,
  patches,
  onZoom,
  onResetZoom,
}: Props) => {
  const query = api.auecWallet.readBalance.useQuery(
    {
      owner_citizen_id: ownerCitizenId,
      game_environment: gameEnvironment,
      start: range.start,
      end: range.end,
      comparison: range.comparison,
    },
    // Keeps the previous graph while the next range loads, without a jump
    { placeholderData: keepPreviousData, retry: false },
  );

  const renderGraph = () => {
    if (query.isPending) return <SkeletonTile className="h-64 sm:h-80" />;

    if (query.isError)
      return (
        <QueryErrorNote
          error={query.error}
          fallbackText="Der Kontostand konnte nicht geladen werden."
          onRetry={() => void query.refetch()}
        />
      );

    const { points } = query.data;
    const end = Math.min(range.end.getTime(), readAt.getTime());
    const start = Math.min(
      range.start?.getTime() ??
        points.at(0)?.time.getTime() ??
        end - MINUTE_MILLISECONDS,
      end - MINUTE_MILLISECONDS,
    );

    if (points.length <= 0)
      return (
        <p className="flex h-64 items-center justify-center rounded-secondary border border-dashed border-white/10 p-8 text-center text-sm text-white/60 sm:h-80 xl:h-auto xl:min-h-80 xl:flex-1">
          Für diesen Zeitraum gibt es keinen Kontostand.
        </p>
      );

    return (
      <>
        <BalanceChart
          className={clsx({ "opacity-50": query.isPlaceholderData })}
          points={toBalanceChartPoints(
            points,
            Math.min(end, visibleUntil.getTime()),
          )}
          start={start}
          end={end}
          patches={patches}
          onZoom={onZoom}
        />

        <p className="mt-2 hidden text-xs text-white/40 pointer-fine:block">
          Markiere einen Bereich im Diagramm, um hineinzuzoomen.
        </p>
      </>
    );
  };

  return (
    <div className="flex flex-col gap-0.5">
      {query.data?.isIncomplete && (
        <Note
          type="warning"
          message="Für diesen Zeitraum gibt es zu viele Daten, deshalb zeigen das Diagramm und die Summen nur den älteren Teil. Wähle einen kürzeren Zeitraum, um alles zu sehen."
        />
      )}

      {query.data?.isComparisonIncomplete && (
        <Note
          type="warning"
          message="Für den Zeitraum davor gibt es zu viele Daten, deshalb stimmen die Prozentwerte nur ungefähr."
        />
      )}

      <div className="grid gap-0.5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <section
          aria-labelledby="auec-wallet-balance-heading"
          className="flex min-w-0 flex-col rounded-primary bg-secondary p-4"
        >
          <div className="mb-4 flex min-h-8 flex-wrap items-center justify-between gap-2">
            <h2
              id="auec-wallet-balance-heading"
              className="font-mono text-lg font-bold uppercase"
            >
              Kontostand
            </h2>

            {range.kind === WalletRangeKind.Zoom && (
              <Button2
                type="button"
                variant={Button2Variant.Secondary}
                onClick={onResetZoom}
              >
                <FaMagnifyingGlassMinus />
                Zoom zurücksetzen
              </Button2>
            )}
          </div>

          {renderGraph()}
        </section>

        <WalletTiles
          className={clsx({ "opacity-50": query.isPlaceholderData })}
          sums={query.data?.sums ?? null}
          comparisonSums={query.data?.comparisonSums ?? null}
          comparison={range.comparison}
        />
      </div>
    </div>
  );
};
