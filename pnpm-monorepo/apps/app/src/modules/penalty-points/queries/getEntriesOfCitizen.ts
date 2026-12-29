import {
  getRequestApiClient,
  throwApplicationErrorForPage,
} from "@/modules/application";
import { RecordStatus } from "@/modules/common/utils/statusFilter";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import {
  MAXIMUM_PAGE_LIMIT,
  PenaltyEntryStatus,
  type PenaltyEntryOutput,
} from "@sam-monorepo/api-contract";
import { listPenaltyEntriesRoute } from "@sam-monorepo/api-contract/routes";
import { type Citizen } from "@sam-monorepo/database/client";
import { CursorDirection } from "@sam-monorepo/domain";

/** All pages: the tab of the citizen has no pagination */
export const getEntriesOfCitizen = withTrace(
  "getEntriesOfCitizen",
  async (
    citizenId: Citizen["id"],
    status: RecordStatus.Active | RecordStatus.All,
  ) => {
    const api = await getRequestApiClient();

    const entries: PenaltyEntryOutput[] = [];
    let cursor: string | undefined;

    try {
      do {
        const page = await api.request(listPenaltyEntriesRoute, {
          query: {
            status:
              status === RecordStatus.Active
                ? PenaltyEntryStatus.Active
                : PenaltyEntryStatus.NotDeleted,
            citizen_id: citizenId,
            limit: MAXIMUM_PAGE_LIMIT,
            cursor,
            direction: CursorDirection.Next,
          },
        });

        entries.push(...page.entries);
        cursor = page.next_cursor ?? undefined;
      } while (cursor);
    } catch (error) {
      return throwApplicationErrorForPage(error);
    }

    return entries;
  },
);
