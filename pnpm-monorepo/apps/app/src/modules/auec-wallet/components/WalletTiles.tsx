import { formatDate } from "@/modules/common/utils/formatDate";
import type { AuecWalletTimeRange, WalletSums } from "@sam-monorepo/domain";
import clsx from "clsx";
import { WalletTile, WalletTileGoal } from "./WalletTile";

interface Props {
  readonly className?: string;
  readonly sums: WalletSums | null;
  readonly comparisonSums: WalletSums | null;
  readonly comparison: AuecWalletTimeRange | null;
}

/** The sums of the range, each with its change against the comparison range */
export const WalletTiles = ({
  className,
  sums,
  comparisonSums,
  comparison,
}: Props) => {
  return (
    <section
      aria-label="Summen"
      className={clsx("flex flex-col gap-0.5", className)}
    >
      <div className="grid grid-cols-2 gap-0.5 xl:grid-cols-1">
        <WalletTile
          label="Einnahmen"
          value={sums?.revenue ?? null}
          previousValue={comparisonSums?.revenue ?? null}
          goal={WalletTileGoal.Increase}
        />
        <WalletTile
          label="Ausgaben"
          value={sums?.expenses ?? null}
          previousValue={comparisonSums?.expenses ?? null}
          goal={WalletTileGoal.Decrease}
        />
        <WalletTile
          label="Gewinn"
          value={sums?.profit ?? null}
          previousValue={comparisonSums?.profit ?? null}
          goal={WalletTileGoal.Increase}
        />
        <WalletTile
          label="Kontostand"
          value={sums?.lastBalance ?? null}
          previousValue={comparisonSums?.lastBalance ?? null}
          goal={WalletTileGoal.Increase}
        />
      </div>

      <p className="rounded-primary bg-secondary px-4 py-2 text-xs text-white/60">
        {comparison
          ? `Im Vergleich zum Zeitraum ${formatDate(comparison.start)} – ${formatDate(comparison.end)}`
          : "Für diesen Zeitraum gibt es keinen Vergleich."}
      </p>
    </section>
  );
};
