import { createCursorPaginationLoader } from "@/modules/common/CursorPagination/createCursorPaginationLoader";
import { TableTile } from "@/modules/common/components/TableTile";
import { type SearchParams } from "nuqs/server";
import { getVariantShips } from "../queries/getVariantShips";
import type { VariantDetail } from "./VariantDetailHeader";
import { VARIANT_SHIP_COLUMNS, VariantShipRow } from "./VariantShipRow";

const loadSearchParams = createCursorPaginationLoader({});

interface Props {
  readonly className?: string;
  readonly variant: VariantDetail;
  readonly searchParams: Promise<SearchParams>;
}

export const VariantShipsTile = async ({
  className,
  variant,
  searchParams,
}: Props) => {
  const { cursor, direction } = await loadSearchParams(searchParams);
  const { ships, nextCursor, prevCursor } = await getVariantShips(variant.id, {
    cursor,
    direction,
  });

  return (
    <TableTile
      className={className}
      heading="Einzelschiffe"
      columns={VARIANT_SHIP_COLUMNS}
      isEmpty={ships.length === 0}
      emptyMessage="Keine Schiffe vorhanden."
      pagination={{ nextCursor, prevCursor }}
    >
      {ships.map((ship) => (
        <VariantShipRow key={ship.id} ship={ship} variant={variant} />
      ))}
    </TableTile>
  );
};
