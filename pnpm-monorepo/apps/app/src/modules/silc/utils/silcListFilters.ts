import {
  defineListFilters,
  sortFilter,
} from "@/modules/common/utils/listFilters";
import {
  RecordStatus,
  statusFilter,
} from "@/modules/common/utils/statusFilter";

export enum SilcBalanceSort {
  BalanceDescending = "balance-desc",
  BalanceAscending = "balance-asc",
  TotalEarnedDescending = "earned-desc",
  TotalEarnedAscending = "earned-asc",
  HandleAscending = "handle-asc",
  HandleDescending = "handle-desc",
}

export const silcBalanceFilters = defineListFilters({
  sort: sortFilter({
    choices: [
      { value: SilcBalanceSort.BalanceDescending, label: "Kontostand ↓" },
      { value: SilcBalanceSort.BalanceAscending, label: "Kontostand ↑" },
      { value: SilcBalanceSort.TotalEarnedDescending, label: "Verdient ↓" },
      { value: SilcBalanceSort.TotalEarnedAscending, label: "Verdient ↑" },
      { value: SilcBalanceSort.HandleAscending, label: "Citizen A - Z" },
      { value: SilcBalanceSort.HandleDescending, label: "Citizen Z - A" },
    ],
    defaultValue: SilcBalanceSort.BalanceDescending,
  }),
});

export const silcTransactionFilters = defineListFilters(
  { status: statusFilter([RecordStatus.Active, RecordStatus.Deleted]) },
  { cursorPagination: true },
);
