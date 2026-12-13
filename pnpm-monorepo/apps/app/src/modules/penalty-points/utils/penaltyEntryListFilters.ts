import { defineListFilters } from "@/modules/common/utils/listFilters";
import {
  RecordStatus,
  statusFilter,
} from "@/modules/common/utils/statusFilter";
import { PenaltyEntryStatus } from "@sam-monorepo/application";

/**
 * Only server components import this file: a client module must not import a
 * value from the package `application`.
 */
export const penaltyEntryListFilters = defineListFilters(
  {
    status: statusFilter({
      [RecordStatus.Active]: PenaltyEntryStatus.Active,
      [RecordStatus.Expired]: PenaltyEntryStatus.Inactive,
      [RecordStatus.Deleted]: PenaltyEntryStatus.Deleted,
    }),
  },
  { cursorPagination: true },
);

/** The tab of a citizen shows no deleted entries */
export const citizenPenaltyEntryFilters = defineListFilters({
  status: statusFilter([RecordStatus.Active, RecordStatus.All]),
});
