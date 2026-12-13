import { requireAuthenticationPage } from "@/modules/auth/server";
import { TableTile } from "@/modules/common/components/TableTile";
import { type SearchParams } from "nuqs/server";
import { getSilcTransactionsPaginated } from "../queries/getSilcTransactionsPaginated";
import { silcTransactionFilters } from "../utils/silcListFilters";
import {
  SILC_TRANSACTION_COLUMNS,
  SilcTransactionRow,
} from "./SilcTransactionRow";

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const AllSilcTransactionsTable = async ({
  className,
  searchParams,
}: Props) => {
  const authentication = await requireAuthenticationPage();
  const filters = await silcTransactionFilters.load(searchParams);
  const { status, cursor, direction } = filters;

  const { transactions, nextCursor, prevCursor } =
    await getSilcTransactionsPaginated(status, cursor, direction);

  const [showEdit, showDelete] = await Promise.all([
    authentication.authorize("silcTransactionOfOtherCitizen", "update"),
    authentication.authorize("silcTransactionOfOtherCitizen", "delete"),
  ]);

  return (
    <TableTile
      className={className}
      heading="Transaktionen"
      columns={SILC_TRANSACTION_COLUMNS}
      isEmpty={transactions.length === 0}
      emptyMessage="Bisher wurden keine SILC verteilt."
      activeFilters={silcTransactionFilters.getActiveFilters(filters)}
      filteredEmptyMessage="Keine Transaktionen für diese Filter."
      pagination={{ nextCursor, prevCursor }}
    >
      {transactions.map((transaction) => (
        <SilcTransactionRow
          key={transaction.id}
          transaction={transaction}
          showEdit={showEdit}
          showDelete={showDelete}
        />
      ))}
    </TableTile>
  );
};
