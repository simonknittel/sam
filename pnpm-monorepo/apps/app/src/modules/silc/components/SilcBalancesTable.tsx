import { requireAuthenticationPage } from "@/modules/auth/server";
import { CitizenCellLink } from "@/modules/common/components/CitizenCellLink";
import { TRow } from "@/modules/common/components/Table";
import {
  TableTile,
  type TableColumn,
} from "@/modules/common/components/TableTile";
import {
  compareBy,
  searchAndSortList,
  SortOrder,
  type SortComparators,
} from "@/modules/common/utils/searchAndSortList";
import type { SilcBalanceRow } from "@sam-monorepo/application";
import clsx from "clsx";
import { type SearchParams } from "nuqs/server";
import { getSilcBalanceOfAllCitizens } from "../queries/getSilcBalanceOfAllCitizens";
import {
  SilcBalanceSort,
  silcBalanceFilters,
} from "../utils/silcListFilters";
import { CreateOrUpdateSilcTransaction } from "./CreateOrUpdateSilcTransaction";

const COLUMNS: TableColumn[] = [
  {
    key: "citizen",
    label: "Citizen",
    track: "minmax(160px,1fr)",
    minWidth: 160,
  },
  { key: "balance", label: "Kontostand", track: "96px", minWidth: 96 },
  { key: "earned", label: "Verdient", track: "96px", minWidth: 96 },
];

const getHandle = (row: SilcBalanceRow) => row.handle;
const getBalance = (row: SilcBalanceRow) => row.silcBalance;
const getTotalEarned = (row: SilcBalanceRow) => row.totalEarnedSilc;

const compareHandles = compareBy(getHandle, SortOrder.Ascending);

const COMPARATORS: SortComparators<SilcBalanceRow, SilcBalanceSort> = {
  [SilcBalanceSort.BalanceDescending]: compareBy(
    getBalance,
    SortOrder.Descending,
    compareHandles,
  ),
  [SilcBalanceSort.BalanceAscending]: compareBy(
    getBalance,
    SortOrder.Ascending,
    compareHandles,
  ),
  [SilcBalanceSort.TotalEarnedDescending]: compareBy(
    getTotalEarned,
    SortOrder.Descending,
    compareHandles,
  ),
  [SilcBalanceSort.TotalEarnedAscending]: compareBy(
    getTotalEarned,
    SortOrder.Ascending,
    compareHandles,
  ),
  [SilcBalanceSort.HandleAscending]: compareHandles,
  [SilcBalanceSort.HandleDescending]: compareBy(
    getHandle,
    SortOrder.Descending,
  ),
};

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const SilcBalancesTable = async ({ className, searchParams }: Props) => {
  const authentication = await requireAuthenticationPage();
  const [showCreate, { sort }, rows] = await Promise.all([
    authentication.authorize("silcTransactionOfOtherCitizen", "create"),
    silcBalanceFilters.load(searchParams),
    getSilcBalanceOfAllCitizens(),
  ]);

  const sortedRows = searchAndSortList(rows, { compare: COMPARATORS[sort] });

  return (
    <TableTile
      className={className}
      heading="Übersicht"
      cta={showCreate ? <CreateOrUpdateSilcTransaction /> : null}
      columns={COLUMNS}
      isEmpty={sortedRows.length === 0}
      emptyMessage="Bisher wurden keine SILC verteilt."
    >
      {sortedRows.map((row) => (
        <BalanceRow key={row.id} row={row} />
      ))}
    </TableTile>
  );
};

interface BalanceRowProps {
  readonly row: SilcBalanceRow;
}

const BalanceRow = ({ row }: BalanceRowProps) => {
  return (
    <TRow>
      <td className="overflow-hidden">
        <CitizenCellLink citizen={row} page="/silc" className="h-8" />
      </td>

      <td
        className={clsx("font-bold", {
          "text-green-500": row.silcBalance > 0,
          "text-red-500": row.silcBalance < 0,
        })}
      >
        {row.silcBalance}
      </td>

      <td className="font-bold">{row.totalEarnedSilc}</td>
    </TRow>
  );
};
