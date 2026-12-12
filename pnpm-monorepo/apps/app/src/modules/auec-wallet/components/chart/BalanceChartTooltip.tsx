import { formatAuec } from "@/modules/common/utils/formatAuec";
import { formatDate } from "@/modules/common/utils/formatDate";
import { getPatchTitle } from "@/modules/common/utils/getPatchTitle";
import type { TooltipContentProps } from "recharts";
import { findPatchAt, type BalanceChartPatch } from "./balanceChartPatches";
import type { BalanceChartPoint } from "./balanceChartPoints";

type Props = Pick<TooltipContentProps, "active" | "payload"> & {
  /** The patches that the graph shows */
  readonly patches: readonly BalanceChartPatch[];
};

/**
 * The value first: the reader knows the series and wants the number. The
 * patch of the time of the value follows, also when its line is before the
 * start of the graph.
 */
export const BalanceChartTooltip = ({ active, payload, patches }: Props) => {
  const point = payload?.at(0)?.payload as BalanceChartPoint | undefined;
  if (!active || !point) return null;

  const patch = findPatchAt(patches, point.time);

  return (
    <div className="rounded-secondary border border-white/10 bg-neutral-900 px-3 py-2 text-sm shadow-lg">
      <p className="font-bold">{formatAuec(point.balance)}</p>
      <p className="text-white/60">{formatDate(new Date(point.time))}</p>
      {patch && <p className="text-white/60">{getPatchTitle(patch)}</p>}
    </div>
  );
};
