import { ScrambleIn } from "@/modules/common/components/ScrambleIn";
import { StatisticTile } from "@/modules/common/components/StatisticTile";
import { TableTile } from "@/modules/common/components/TableTile";
import { OnboardingTargetId } from "@/modules/onboarding/utils/targets";
import { type SearchParams } from "nuqs/server";
import { getOrgFleetFilterChoices } from "../queries/getFleetFilterChoices";
import { getOrgFleet } from "../queries/getOrgFleet";
import { orgFleetFilters } from "../utils/fleetListFilters";
import { FLEET_COLUMNS, FleetRow } from "./FleetRow";
import { FleetValueTiles } from "./FleetValueTiles";

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const OrgFleetTile = async ({ className, searchParams }: Props) => {
  const filters = await orgFleetFilters.load(
    searchParams,
    await getOrgFleetFilterChoices(),
  );
  const {
    flight_ready,
    acquisition_source,
    sort,
    variantTags,
    manufacturerIds,
    q,
    cursor,
    direction,
  } = filters;

  const { fleet, totalCitizens, totalShips, value, nextCursor, prevCursor } =
    await getOrgFleet({
      flightReady: flight_ready,
      acquisitionSource: acquisition_source,
      variantTagIds: variantTags,
      manufacturerIds: manufacturerIds,
      sort,
      searchQuery: q,
      cursor,
      direction,
    });

  return (
    <section
      className={className}
      data-onboarding-target={OnboardingTargetId.OrgFleet}
    >
      <section className="mb-0.5 grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-0.5">
        <StatisticTile label="Schiffe">
          <ScrambleIn
            text={totalShips.toLocaleString("de-de")}
            characters="1234567890."
          />
        </StatisticTile>

        <StatisticTile label="Citizen">
          <ScrambleIn
            text={totalCitizens.toLocaleString("de-de")}
            characters="1234567890."
          />
        </StatisticTile>

        <FleetValueTiles value={value} />
      </section>

      <TableTile
        columns={FLEET_COLUMNS}
        isEmpty={fleet.length === 0}
        emptyMessage="Keine Schiffe vorhanden."
        activeFilters={orgFleetFilters.getActiveFilters(filters)}
        filteredEmptyMessage="Keine Schiffe für diese Filter."
        pagination={{ nextCursor, prevCursor }}
      >
        {fleet.map((row) => (
          <FleetRow key={row.variant.id} row={row} />
        ))}
      </TableTile>
    </section>
  );
};
