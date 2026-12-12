import { getSilcBalanceOfAllCitizens } from "../queries/getSilcBalanceOfAllCitizens";
import { AuecConversionPreview } from "./AuecConversionPreview";

/** Needs `silcBalanceOfOtherCitizen;read` */
export const AuecConversionTotal = async () => {
  const silcBalances = await getSilcBalanceOfAllCitizens();
  const totalSilc = silcBalances.reduce(
    (total, balance) => total + balance.silcBalance,
    0,
  );

  return <AuecConversionPreview totalSilc={totalSilc} />;
};
