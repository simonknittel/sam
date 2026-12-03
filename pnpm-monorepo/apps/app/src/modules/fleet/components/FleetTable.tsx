import { Table, TBody, THead, TRow } from "@/modules/common/components/Table";
import { formatAuec } from "@/modules/common/utils/formatAuec";
import { VariantStatus } from "@sam-monorepo/database/client";
import { FaRegCheckCircle } from "react-icons/fa";
import { FaRegCircleXmark } from "react-icons/fa6";
import type { ShipVariant } from "../queries/shipQuery";
import { formatUsdPrice } from "../utils/formatPrice";
import { VariantTagBadge } from "./VariantTagBadge";
import { VariantWithLogo } from "./VariantWithLogo";

interface FleetRow {
  variant: ShipVariant;
  count: number;
}

const COLUMNS = "256px 1fr 80px 128px 160px 80px";

interface Props {
  readonly className?: string;
  readonly fleet: FleetRow[];
}

export const FleetTable = ({ className, fleet }: Props) => {
  return (
    <Table className={className} columns={COLUMNS} minWidth={800}>
      <THead>
        <th>Schiff</th>
        <th>Tags</th>
        <th className="text-center">Status</th>
        <th className="text-right">Wert (USD)</th>
        <th className="text-right">Wert (aUEC)</th>
        <th className="text-right">Anzahl</th>
      </THead>

      <TBody>
        {fleet.map((row) => (
          <TRow key={row.variant.id}>
            <td className="overflow-hidden">
              <VariantWithLogo
                variant={row.variant}
                manufacturer={row.variant.series.manufacturer}
                fullWidth
              />
            </td>

            <td className="overflow-hidden">
              <div className="flex flex-wrap gap-1 overflow-hidden">
                {row.variant.tags
                  .toSorted((a, b) => a.key.localeCompare(b.key))
                  .map((tag) => (
                    <VariantTagBadge key={tag.id} tag={tag} />
                  ))}
              </div>
            </td>

            <td className="flex justify-center overflow-hidden">
              {row.variant.status === VariantStatus.FLIGHT_READY && (
                <FaRegCheckCircle title="Flight ready" />
              )}
              {row.variant.status === VariantStatus.NOT_FLIGHT_READY && (
                <FaRegCircleXmark
                  title="Nicht flight ready"
                  className="text-brand-red-500"
                />
              )}
            </td>

            <td className="overflow-hidden text-right">
              {row.variant.storePriceUsdCents === null
                ? "-"
                : formatUsdPrice(row.variant.storePriceUsdCents)}
            </td>

            <td className="overflow-hidden text-right">
              {row.variant.inGamePriceAuec === null
                ? "-"
                : formatAuec(row.variant.inGamePriceAuec)}
            </td>

            <td className="overflow-hidden text-right">{row.count || null}</td>
          </TRow>
        ))}
      </TBody>
    </Table>
  );
};
