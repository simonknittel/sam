import {
  getApplicationContext,
  getRequestActor,
  throwApplicationErrorForPage,
} from "@/modules/application";
import { citizenLogTableFilters } from "@/modules/citizen/utils/citizenLogTableFilters";
import {
  TableTile,
  type TableColumn,
} from "@/modules/common/components/TableTile";
import {
  findIdentityLogTablePage,
  UnknownCursorBehavior,
} from "@sam-monorepo/application";
import type { SearchParams } from "nuqs/server";
import { getOtherTableFilterChoices } from "../queries/getCitizenLogTableFilterChoices";
import { CITIZEN_LOG_TABLE_COLUMNS } from "./citizenLogTableColumns";
import { OtherTableRow } from "./OtherTableRow";

const COLUMNS: TableColumn[] = [
  CITIZEN_LOG_TABLE_COLUMNS.citizen,
  {
    key: "type",
    label: "Merkmal",
    track: "minmax(140px,1fr)",
    minWidth: 140,
  },
  { key: "content", label: "Wert", track: "minmax(200px,2fr)", minWidth: 200 },
  ...CITIZEN_LOG_TABLE_COLUMNS.end,
];

const PAGE_SIZE = 50;

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const OtherTableTile = async ({ className, searchParams }: Props) => {
  const filters = await citizenLogTableFilters.load(
    searchParams,
    await getOtherTableFilterChoices(),
  );
  const { type, confirmation, sort, cursor, direction } = filters;

  const { rows, nextCursor, prevCursor } = await findIdentityLogTablePage(
    getApplicationContext(),
    await getRequestActor(),
    {
      filters: {
        types: type,
        confirmationValues: confirmation,
      },
      sort,
      cursor,
    },
    {
      pageSize: PAGE_SIZE,
      direction,
      unknownCursor: UnknownCursorBehavior.FirstPage,
    },
  ).catch(throwApplicationErrorForPage);

  return (
    <TableTile
      className={className}
      columns={COLUMNS}
      isEmpty={rows.length === 0}
      emptyMessage="Noch keine Einträge."
      activeFilters={citizenLogTableFilters.getActiveFilters(filters)}
      filteredEmptyMessage="Keine Einträge für diese Filter."
      pagination={{ nextCursor, prevCursor }}
      bodyClassName="text-sm"
    >
      {rows.map((log) => (
        <OtherTableRow key={log.id} log={log} />
      ))}
    </TableTile>
  );
};
