import { requireAuthenticationPage } from "@/modules/auth/server";
import { ScrambleIn } from "@/modules/common/components/ScrambleIn";
import { StatisticTile } from "@/modules/common/components/StatisticTile";
import { TableTile } from "@/modules/common/components/TableTile";
import { forbidden } from "next/navigation";
import { type SearchParams } from "nuqs/server";
import { getMyFleetFilterChoices } from "../queries/getFleetFilterChoices";
import { getMyFleet } from "../queries/getMyFleet";
import { shipListFilters } from "../utils/fleetListFilters";
import { CreateShipButton } from "./CreateShipButton";
import { FleetValueTiles } from "./FleetValueTiles";
import { getShipColumns, ShipRow } from "./ShipRow";

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const MyFleetTile = async ({ className, searchParams }: Props) => {
  const authentication = await requireAuthenticationPage();
  if (!(await authentication.authorize("ship", "manage"))) forbidden();

  const filters = await shipListFilters.load(
    searchParams,
    await getMyFleetFilterChoices(),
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

  const { ships, total, value, nextCursor, prevCursor } = await getMyFleet({
    flightReady: flight_ready,
    acquisitionSource: acquisition_source,
    variantTagIds: variantTags,
    manufacturerIds: manufacturerIds,
    sort,
    status,
    searchQuery: q,
    cursor,
    direction,
  });

  return (
    <section className={className}>
      <section className="mb-0.5 grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-0.5">
        <StatisticTile label="Schiffe">
          <ScrambleIn
            text={total.toLocaleString("de-de")}
            characters="1234567890."
          />
        </StatisticTile>

        <FleetValueTiles value={value} />
      </section>

      <TableTile
        heading="Meine Schiffe"
        cta={<CreateShipButton />}
        columns={getShipColumns(true)}
        isEmpty={ships.length === 0}
        emptyMessage="Du hast noch keine Schiffe eingetragen."
        activeFilters={shipListFilters.getActiveFilters(filters)}
        filteredEmptyMessage="Keine Schiffe für diese Filter."
        pagination={{ nextCursor, prevCursor }}
      >
        {ships.map((ship) => (
          <ShipRow key={ship.id} ship={ship} editable />
        ))}
      </TableTile>
    </section>
  );
};
