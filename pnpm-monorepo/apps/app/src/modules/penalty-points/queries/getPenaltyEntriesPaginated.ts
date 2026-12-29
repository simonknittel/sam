import {
  getRequestApiClient,
  throwApplicationErrorForPage,
  withKnownCursor,
} from "@/modules/application";
import { CursorDirection } from "@/modules/common/CursorPagination/cursorPaginationParsers";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { PenaltyEntryStatus } from "@sam-monorepo/api-contract";
import { listPenaltyEntriesRoute } from "@sam-monorepo/api-contract/routes";
import { cache } from "react";

const PENALTY_ENTRIES_PAGE_SIZE = 50;

export const getPenaltyEntriesPaginated = cache(
  withTrace(
    "getPenaltyEntriesPaginated",
    async (
      status: PenaltyEntryStatus = PenaltyEntryStatus.Active,
      cursor: string | null = null,
      direction: CursorDirection = CursorDirection.Next,
    ) => {
      const api = await getRequestApiClient();

      try {
        const page = await withKnownCursor(cursor, (knownCursor) =>
          api.request(listPenaltyEntriesRoute, {
            query: {
              status,
              limit: PENALTY_ENTRIES_PAGE_SIZE,
              cursor: knownCursor,
              direction,
            },
          }),
        );

        return {
          entries: page.entries,
          nextCursor: page.next_cursor,
          prevCursor: page.previous_cursor,
        };
      } catch (error) {
        return throwApplicationErrorForPage(error);
      }
    },
  ),
);
