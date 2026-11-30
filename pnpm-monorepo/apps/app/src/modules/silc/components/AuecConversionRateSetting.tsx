import { Tile } from "@/modules/common/components/Tile";
import clsx from "clsx";
import { getAuecConversionRate } from "../queries/getAuecConversionRate";
import { getSilcBalanceOfAllCitizens } from "../queries/getSilcBalanceOfAllCitizens";
import { AuecConversionRateSettingClient } from "./AuecConversionRateSettingClient";

interface Props {
  readonly className?: string;
  /** The total needs `silcBalanceOfOtherCitizen;read` */
  readonly showTotalSilc: boolean;
}

export const AuecConversionRateSetting = async ({
  className,
  showTotalSilc,
}: Props) => {
  const [conversionRate, silcBalances] = await Promise.all([
    getAuecConversionRate(),
    showTotalSilc ? getSilcBalanceOfAllCitizens() : null,
  ]);

  const totalSilc =
    silcBalances?.reduce((total, balance) => total + balance.silcBalance, 0) ??
    null;

  return (
    <Tile heading="aUEC Umrechnungskurs" className={clsx(className)}>
      <AuecConversionRateSettingClient
        conversionRate={conversionRate}
        totalSilc={totalSilc}
      />
    </Tile>
  );
};
