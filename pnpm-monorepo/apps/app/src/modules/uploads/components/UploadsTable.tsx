import {
  TableTile,
  type TableColumn,
} from "@/modules/common/components/TableTile";
import type { SearchParams } from "nuqs/server";
import { getUploadFilterChoices } from "../queries/getUploadFilterChoices";
import { getUploads } from "../queries/getUploads";
import { uploadListFilters } from "../utils/uploadListFilters";
import { UploadRow } from "./UploadRow";

/**
 * The preview column's header carries its name for screen readers only —
 * inside the cell rather than on it, since a `sr-only` `<th>` leaves the
 * grid and would shift every following header out of its column.
 */
const COLUMNS: TableColumn[] = [
  {
    key: "preview",
    label: <span className="sr-only">Vorschau</span>,
    track: "48px",
    minWidth: 48,
  },
  {
    key: "fileName",
    label: "Dateiname",
    track: "minmax(200px,1.5fr)",
    minWidth: 200,
  },
  { key: "size", label: "Größe", track: "100px", minWidth: 100 },
  { key: "createdAt", label: "Hochgeladen", track: "150px", minWidth: 150 },
  {
    key: "usage",
    label: "Verwendung",
    track: "minmax(240px,2fr)",
    minWidth: 240,
  },
];

const MANAGER_COLUMNS: TableColumn[] = [
  {
    key: "createdBy",
    label: "Hochgeladen von",
    track: "150px",
    minWidth: 150,
  },
  {
    key: "actions",
    label: "Aktionen",
    track: "130px",
    minWidth: 130,
    headerClassName: "sr-only",
  },
];

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const UploadsTable = async ({ className, searchParams }: Props) => {
  const filters = await uploadListFilters.load(
    searchParams,
    await getUploadFilterChoices(),
  );
  const {
    usage,
    period: { from, to },
    q: query,
    createdById,
    cursor,
    direction,
  } = filters;

  const { uploads, canManage, nextCursor, prevCursor } = await getUploads(
    usage,
    from,
    to,
    query,
    createdById,
    cursor,
    direction,
  );

  return (
    <TableTile
      className={className}
      columns={canManage ? [...COLUMNS, ...MANAGER_COLUMNS] : COLUMNS}
      isEmpty={uploads.length === 0}
      emptyMessage={
        canManage
          ? "Es wurden bisher keine Dateien hochgeladen."
          : "Du hast bisher keine Dateien hochgeladen."
      }
      activeFilters={uploadListFilters.getActiveFilters(filters)}
      filteredEmptyMessage="Keine Uploads für diese Filter."
      pagination={{ nextCursor, prevCursor }}
      bodyClassName="text-sm"
    >
      {uploads.map((upload) => (
        <UploadRow key={upload.id} upload={upload} canManage={canManage} />
      ))}
    </TableTile>
  );
};
