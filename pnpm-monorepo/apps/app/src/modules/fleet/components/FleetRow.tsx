import { TRow } from "@/modules/common/components/Table";
import type { TableColumn } from "@/modules/common/components/TableTile";
import { formatAuec } from "@/modules/common/utils/formatAuec";
import { VariantStatus } from "@sam-monorepo/database/client";
import { FaRegCheckCircle } from "react-icons/fa";
import { FaRegCircleXmark } from "react-icons/fa6";
import type { ShipVariant } from "../queries/shipQuery";
import { formatUsdPrice } from "../utils/formatPrice";
import { VariantTagBadge } from "./VariantTagBadge";
import { VariantWithLogo } from "./VariantWithLogo";

export interface FleetRowData {
  readonly variant: ShipVariant;
  readonly count: number;
}

export const FLEET_COLUMNS: TableColumn[] = [
  { key: "ship", label: "Schiff", track: "256px", minWidth: 256 },
  { key: "tags", label: "Tags", track: "1fr", minWidth: 120 },
  {
    key: "status",
    label: "Status",
    track: "80px",
    minWidth: 80,
    headerClassName: "text-center",
  },
  {
    key: "usd",
    label: "Wert (USD)",
    track: "128px",
    minWidth: 128,
    headerClassName: "text-right",
  },
  {
    key: "auec",
    label: "Wert (aUEC)",
    track: "160px",
    minWidth: 160,
    headerClassName: "text-right",
  },
  {
    key: "count",
    label: "Anzahl",
    track: "80px",
    minWidth: 80,
    headerClassName: "text-right",
  },
];

interface Props {
  readonly row: FleetRowData;
}

export const FleetRow = ({ row }: Props) => {
  return (
    <TRow>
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
  );
};
