import { ScrambleIn } from "@/modules/common/components/ScrambleIn";
import { StatisticTile } from "@/modules/common/components/StatisticTile";
import { TableTile } from "@/modules/common/components/TableTile";
import { type SearchParams } from "nuqs/server";
import { getCitizenFleet } from "../queries/getCitizenFleet";
import { getCitizenFleetFilterChoices } from "../queries/getFleetFilterChoices";
import { shipListFilters } from "../utils/fleetListFilters";
import { getShipColumns, ShipRow } from "./ShipRow";

interface Props {
  readonly className?: string;
  readonly citizenId: string;
  readonly searchParams: Promise<SearchParams>;
}

export const CitizenFleetTile = async ({
  className,
  citizenId,
  searchParams,
}: Props) => {
  const filters = await shipListFilters.load(
    searchParams,
    await getCitizenFleetFilterChoices(citizenId),
  );
  const {
    flight_ready,
    acquisition_source,
    sort,
    variantTags,
    manufacturerIds,
    status,
    q,
    cursor,
    direction,
  } = filters;

  const { ships, total, nextCursor, prevCursor } = await getCitizenFleet(
    citizenId,
    {
      flightReady: flight_ready,
      acquisitionSource: acquisition_source,
      variantTagIds: variantTags,
      manufacturerIds: manufacturerIds,
      sort,
      status,
      searchQuery: q,
      cursor,
      direction,
    },
  );

  return (
    <section className={className}>
      <StatisticTile label="Schiffe" className="flex-1">
        <ScrambleIn
          text={total.toLocaleString("de-de")}
          characters="1234567890."
        />
      </StatisticTile>

      <TableTile
        className="mt-0.5"
        columns={getShipColumns(false)}
        isEmpty={ships.length === 0}
        emptyMessage="Keine Schiffe vorhanden."
        activeFilters={shipListFilters.getActiveFilters(filters)}
        filteredEmptyMessage="Keine Schiffe für diese Filter."
        pagination={{ nextCursor, prevCursor }}
      >
        {ships.map((ship) => (
          <ShipRow key={ship.id} ship={ship} editable={false} />
        ))}
      </TableTile>
    </section>
  );
};
