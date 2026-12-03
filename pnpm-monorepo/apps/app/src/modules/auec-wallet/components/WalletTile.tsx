import { StatisticTile } from "@/modules/common/components/StatisticTile";
import { formatAuecNumber } from "@/modules/common/utils/formatAuec";
import { computeRelativeChange } from "@sam-monorepo/domain";
import clsx from "clsx";
import { FaArrowDown, FaArrowUp } from "react-icons/fa6";

export enum WalletTileGoal {
  /** For example the revenue */
  Increase = "increase",
  /** The expenses */
  Decrease = "decrease",
}

const percentFormat = new Intl.NumberFormat("de-DE", {
  style: "percent",
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

interface ChangeProps {
  readonly change: number | null;
  readonly goal: WalletTileGoal;
}

/**
 * The arrow and the sign carry the direction, the color only tells whether
 * the direction is good
 */
const Change = ({ change, goal }: ChangeProps) => {
  if (change === null)
    return (
      <span className="text-white/40" title="Kein Vergleich möglich">
        –
      </span>
    );

  const isGood = goal === WalletTileGoal.Increase ? change > 0 : change < 0;
  const Icon = change > 0 ? FaArrowUp : FaArrowDown;

  return (
    <span
      className={clsx("inline-flex items-center gap-1", {
        "text-green-400": change !== 0 && isGood,
        "text-red-400": change !== 0 && !isGood,
      })}
    >
      {change !== 0 && <Icon aria-hidden className="text-sm" />}
      {percentFormat.format(change)}
    </span>
  );
};

interface Props {
  readonly label: string;
  /** Null without a row in the range */
  readonly value: bigint | null;
  /** Null without a comparison range or without a row in it */
  readonly previousValue: bigint | null;
  readonly goal: WalletTileGoal;
}

export const WalletTile = ({ label, value, previousValue, goal }: Props) => {
  const formattedValue = value === null ? null : formatAuecNumber(value);

  return (
    <StatisticTile
      label={label}
      className="min-w-0"
      secondaryValue={
        value !== null && (
          <Change
            change={computeRelativeChange(value, previousValue)}
            goal={goal}
          />
        )
      }
    >
      {formattedValue === null ? (
        <span className="text-white/40">–</span>
      ) : (
        <span
          className="block text-xl wrap-anywhere sm:text-3xl"
          title={`${formattedValue} aUEC`}
        >
          {formattedValue}
          <span className="text-base font-bold text-white/40 normal-case">
            {" "}
            aUEC
          </span>
        </span>
      )}
    </StatisticTile>
  );
};
