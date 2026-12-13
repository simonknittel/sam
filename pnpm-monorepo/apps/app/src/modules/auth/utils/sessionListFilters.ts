import {
  defineListFilters,
  sortFilter,
} from "@/modules/common/utils/listFilters";
import {
  RecordStatus,
  statusFilter,
} from "@/modules/common/utils/statusFilter";
import { SessionSort, SessionStatus } from "@sam-monorepo/application";

/**
 * Only server components import this file: a client module must not import a
 * value from the package `application`.
 */
export const sessionListFilters = defineListFilters({
  status: statusFilter({
    [RecordStatus.Active]: SessionStatus.Active,
    [RecordStatus.Expired]: SessionStatus.Expired,
    [RecordStatus.All]: SessionStatus.All,
  }),
  sort: sortFilter({
    choices: [
      { value: SessionSort.NewestFirst, label: "Neueste zuerst" },
      { value: SessionSort.OldestFirst, label: "Älteste zuerst" },
    ],
    defaultValue: SessionSort.NewestFirst,
  }),
});
