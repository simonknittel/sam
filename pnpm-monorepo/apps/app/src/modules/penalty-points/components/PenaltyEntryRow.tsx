import { CitizenCellLink } from "@/modules/common/components/CitizenCellLink";
import { TRow } from "@/modules/common/components/Table";
import type { TableColumn } from "@/modules/common/components/TableTile";
import { formatDate } from "@/modules/common/utils/formatDate";
import type {
  PenaltyEntryCitizenOutput,
  PenaltyEntryOutput,
} from "@sam-monorepo/api-contract";
import clsx from "clsx";
import { DeletePenaltyEntry } from "./DeletePenaltyEntry";

const CITIZEN_COLUMN: TableColumn = {
  key: "citizen",
  label: "Citizen",
  track: "140px",
  minWidth: 140,
};

const COLUMNS: TableColumn[] = [
  { key: "points", label: "Punkte", track: "64px", minWidth: 64 },
  { key: "createdAt", label: "Erstellt", track: "140px", minWidth: 140 },
  { key: "createdBy", label: "Von", track: "140px", minWidth: 140 },
  { key: "expiresAt", label: "Verfällt", track: "140px", minWidth: 140 },
  {
    key: "reason",
    label: "Begründung",
    track: "minmax(300px,1fr)",
    minWidth: 300,
  },
  {
    key: "actions",
    label: "Aktionen",
    track: "32px",
    minWidth: 32,
    headerClassName: "sr-only",
  },
];

export const getPenaltyEntryColumns = (showCitizenColumn: boolean) =>
  showCitizenColumn ? [CITIZEN_COLUMN, ...COLUMNS] : COLUMNS;

const toDate = (value: string | null) =>
  value === null ? null : new Date(value);

const toCellCitizen = (citizen: PenaltyEntryCitizenOutput | null) =>
  citizen && {
    id: citizen.id,
    handle: citizen.handle,
    deletedAt: toDate(citizen.deleted_at),
  };

interface Props {
  readonly entry: PenaltyEntryOutput;
  readonly showCitizenColumn: boolean;
  readonly showDelete: boolean;
}

export const PenaltyEntryRow = ({
  entry,
  showCitizenColumn,
  showDelete,
}: Props) => {
  return (
    <TRow>
      {showCitizenColumn && (
        <td className="overflow-hidden">
          <CitizenCellLink
            className="h-8"
            citizen={toCellCitizen(entry.citizen)}
            page="/penalty-points"
          />
        </td>
      )}

      <td className="font-bold">{entry.points}</td>

      <td>{formatDate(new Date(entry.created_at))}</td>

      <td className="overflow-hidden">
        <CitizenCellLink
          className="h-8"
          citizen={toCellCitizen(entry.created_by)}
        />
      </td>

      <td
        className={clsx({
          "text-neutral-500 italic": !entry.expires_at,
        })}
      >
        {entry.expires_at ? formatDate(new Date(entry.expires_at)) : "-"}
      </td>

      <td
        title={entry.reason || "Keine Begründung"}
        className={clsx("truncate", {
          "text-neutral-500 italic": !entry.reason,
        })}
      >
        {entry.reason || "Keine Begründung"}
      </td>

      <td className="flex items-center">
        {showDelete && !entry.deleted_at && (
          <DeletePenaltyEntry entry={entry} />
        )}
      </td>
    </TRow>
  );
};
