import {
  defineListFilters,
  textFilter,
} from "@/modules/common/utils/listFilters";
import {
  RecordStatus,
  statusFilter,
} from "@/modules/common/utils/statusFilter";
import { FlowStatus } from "@sam-monorepo/application";

/**
 * Only server components import this file: a client module must not import a
 * value from the package `application`.
 */
export const flowListFilters = defineListFilters({
  q: textFilter({ label: "Name oder Slug" }),
  status: statusFilter({
    [RecordStatus.Active]: FlowStatus.Active,
    [RecordStatus.Deleted]: FlowStatus.Deleted,
    [RecordStatus.All]: FlowStatus.All,
  }),
});
