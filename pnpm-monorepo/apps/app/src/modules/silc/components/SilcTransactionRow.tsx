import { CitizenCellLink } from "@/modules/common/components/CitizenCellLink";
import { TRow } from "@/modules/common/components/Table";
import type { TableColumn } from "@/modules/common/components/TableTile";
import { formatDate } from "@/modules/common/utils/formatDate";
import type { SilcTransactionTableRow } from "@sam-monorepo/application";
import clsx from "clsx";
import { CreateOrUpdateSilcTransaction } from "./CreateOrUpdateSilcTransaction";
import { DeleteSilcTransaction } from "./DeleteSilcTransaction";

export const SILC_TRANSACTION_COLUMNS: TableColumn[] = [
  { key: "date", label: "Datum", track: "144px", minWidth: 144 },
  { key: "receiver", label: "Empfänger", track: "160px", minWidth: 160 },
  { key: "value", label: "Wert", track: "88px", minWidth: 88 },
  {
    key: "description",
    label: "Beschreibung",
    track: "minmax(100px,1fr)",
    minWidth: 100,
  },
  { key: "createdBy", label: "Von", track: "160px", minWidth: 160 },
  {
    key: "actions",
    label: "Aktionen",
    track: "64px",
    minWidth: 64,
    headerClassName: "sr-only",
  },
];

interface Props {
  readonly transaction: SilcTransactionTableRow;
  readonly showEdit: boolean;
  readonly showDelete: boolean;
}

export const SilcTransactionRow = ({
  transaction,
  showEdit,
  showDelete,
}: Props) => {
  const citizen = transaction.updatedBy || transaction.createdBy;

  return (
    <TRow>
      <td>{formatDate(transaction.createdAt)}</td>

      <td className="flex h-8 items-center overflow-hidden">
        <CitizenCellLink
          citizen={transaction.receiver}
          page="/silc"
          className="h-full"
        />
      </td>

      <td
        className={clsx("font-bold", {
          "text-green-500": transaction.value > 0,
          "text-red-500": transaction.value < 0,
        })}
      >
        {transaction.value}
      </td>

      <td title={transaction.description || undefined} className="truncate">
        {transaction.description}
      </td>

      <td className="flex h-8 items-center overflow-hidden">
        {citizen && <CitizenCellLink citizen={citizen} className="h-full" />}
      </td>

      <td className="flex h-8 items-center overflow-hidden">
        <span className="flex h-full items-center gap-1">
          {showEdit && !transaction.deletedAt && (
            <CreateOrUpdateSilcTransaction
              transaction={transaction}
              className="flex-none"
            />
          )}
          {showDelete && !transaction.deletedAt && (
            <DeleteSilcTransaction id={transaction.id} className="flex-none" />
          )}
        </span>
      </td>
    </TRow>
  );
};
