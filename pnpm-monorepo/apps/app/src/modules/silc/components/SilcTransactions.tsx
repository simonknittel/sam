import { requireAuthenticationPage } from "@/modules/auth/server";
import { TableTile } from "@/modules/common/components/TableTile";
import type { Citizen } from "@sam-monorepo/database/client";
import { getSilcTransactionsOfCitizen } from "../queries/getSilcTransactionsOfCitizen";
import {
  SILC_TRANSACTION_COLUMNS,
  SilcTransactionRow,
} from "./SilcTransactionRow";

interface Props {
  readonly className?: string;
  readonly citizenId: Citizen["id"];
}

export const SilcTransactions = async ({ className, citizenId }: Props) => {
  const authentication = await requireAuthenticationPage();

  const entries = await getSilcTransactionsOfCitizen(citizenId);

  const [showEdit, showDelete] = await Promise.all([
    authentication.authorize("silcTransactionOfOtherCitizen", "update"),
    authentication.authorize("silcTransactionOfOtherCitizen", "delete"),
  ]);

  return (
    <TableTile
      className={className}
      heading="Transaktionen"
      columns={SILC_TRANSACTION_COLUMNS}
      isEmpty={entries.length === 0}
      emptyMessage="Bisher wurden keine SILC verteilt."
    >
      {entries.map((transaction) => (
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
