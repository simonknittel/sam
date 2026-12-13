import {
  getApplicationContext,
  getRequestActor,
  throwApplicationErrorForPage,
} from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { listMyShips, UnknownCursorBehavior } from "@sam-monorepo/application";
import { cache } from "react";
import {
  toOwnerShipsInput,
  toShipsPage,
  type ShipListFilterValues,
} from "../utils/fleetListMapping";

export const getMyFleet = cache(
  withTrace("getMyFleet", async (filters: ShipListFilterValues) => {
    try {
      return toShipsPage(
        await listMyShips(
          getApplicationContext(),
          await getRequestActor(),
          toOwnerShipsInput(filters),
          {
            direction: filters.direction,
            unknownCursor: UnknownCursorBehavior.FirstPage,
          },
        ),
      );
    } catch (error) {
      return throwApplicationErrorForPage(error);
    }
  }),
);
