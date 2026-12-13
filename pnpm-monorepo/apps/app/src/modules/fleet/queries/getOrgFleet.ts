import {
  getApplicationContext,
  getRequestActor,
  throwApplicationErrorForPage,
} from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import {
  listOrgFleet,
  OrgFleetSort,
  UnknownCursorBehavior,
} from "@sam-monorepo/application";
import { cache } from "react";
import {
  toAcquisitionSourceFilter,
  toFleetValue,
  toFlightReadyFilter,
  toShipVariant,
} from "../utils/fleetListMapping";
import type { orgFleetFilters } from "../utils/fleetListFilters";
import { FleetSortParameter } from "../utils/fleetSearchParameters";
import { FLEET_PAGE_SIZE } from "./shipQuery";

const toOrgFleetSort = (sort: FleetSortParameter) => {
  switch (sort) {
    case FleetSortParameter.NameAscending:
      return OrgFleetSort.NameAscending;

    case FleetSortParameter.NameDescending:
      return OrgFleetSort.NameDescending;

    case FleetSortParameter.CountAscending:
      return OrgFleetSort.CountAscending;

    case FleetSortParameter.CountDescending:
      return OrgFleetSort.CountDescending;

    default:
      throw new Error(`Unknown sort: ${sort satisfies never}`);
  }
};

type OrgFleetFilterValues = Awaited<ReturnType<typeof orgFleetFilters.load>>;

export const getOrgFleet = cache(
  withTrace(
    "getOrgFleet",
    async ({
      flight_ready,
      acquisition_source,
      variantTags,
      manufacturerIds,
      sort,
      q,
      cursor,
      direction,
    }: OrgFleetFilterValues) => {
      try {
        const output = await listOrgFleet(
          getApplicationContext(),
          await getRequestActor(),
          {
            flight_ready: toFlightReadyFilter(flight_ready),
            acquisition_source: toAcquisitionSourceFilter(acquisition_source),
            variant_tag_ids: variantTags,
            manufacturer_ids: manufacturerIds,
            query: q || undefined,
            sort: toOrgFleetSort(sort),
            limit: FLEET_PAGE_SIZE,
            cursor: cursor ?? undefined,
          },
          { direction, unknownCursor: UnknownCursorBehavior.FirstPage },
        );

        return {
          fleet: output.fleet.map((entry) => ({
            variant: toShipVariant(entry.variant),
            count: entry.count,
          })),
          totalCitizens: output.total_citizens,
          totalShips: output.total_ships,
          value: toFleetValue(output.value),
          nextCursor: output.next_cursor,
          prevCursor: output.previous_cursor,
        };
      } catch (error) {
        return throwApplicationErrorForPage(error);
      }
    },
  ),
);
