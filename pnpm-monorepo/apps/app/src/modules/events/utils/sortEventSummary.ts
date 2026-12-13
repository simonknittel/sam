import {
  compareBy,
  searchAndSortList,
  SortOrder,
  type SortComparators,
} from "@/modules/common/utils/searchAndSortList";
import { EventSummarySort } from "./eventSummaryFilters";

export interface EventSummaryRow {
  readonly name: string;
  readonly count: number;
}

const getName = (row: EventSummaryRow) => row.name;
const getCount = (row: EventSummaryRow) => row.count;
const byNameAscending = compareBy(getName, SortOrder.Ascending);

const COMPARATORS: SortComparators<EventSummaryRow, EventSummarySort> = {
  [EventSummarySort.NameAscending]: byNameAscending,
  [EventSummarySort.NameDescending]: compareBy(getName, SortOrder.Descending),
  [EventSummarySort.CountDescending]: compareBy(
    getCount,
    SortOrder.Descending,
    byNameAscending,
  ),
  [EventSummarySort.CountAscending]: compareBy(
    getCount,
    SortOrder.Ascending,
    byNameAscending,
  ),
};

export const sortEventSummary = <Row extends EventSummaryRow>(
  rows: readonly Row[],
  sort: EventSummarySort,
) => searchAndSortList(rows, { compare: COMPARATORS[sort] });
