import { CitizenAvatarSize } from "@/modules/common/components/CitizenAvatarSize";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { Link } from "@/modules/common/components/Link";
import { TRow } from "@/modules/common/components/Table";
import {
  TableTile,
  type TableColumn,
} from "@/modules/common/components/TableTile";
import { formatDate } from "@/modules/common/utils/formatDate";
import type { WikiPageSnapshotRow, WikiScope } from "@sam-monorepo/application";
import { WikiPageSnapshotKind } from "@sam-monorepo/database/client";
import clsx from "clsx";
import { FaArrowLeft } from "react-icons/fa";
import type { WikiSharedContextPage } from "../queries/getWikiContext";
import { getWikiPageSnapshotRows } from "../queries/getWikiPageSnapshotRows";
import { getWikiPageRouteHref } from "../utils/wikiPageHref";
import { WikiPageIcon } from "./WikiPageIcon";
import { WikiSnapshotRestoreButton } from "./WikiSnapshotRestoreButton";

const COLUMNS: TableColumn[] = [
  { key: "name", label: "Name", track: "minmax(200px,1fr)", minWidth: 200 },
  { key: "kind", label: "Typ", track: "120px", minWidth: 120 },
  { key: "createdAt", label: "Erstellt", track: "160px", minWidth: 160 },
  { key: "createdBy", label: "Erstellt von", track: "160px", minWidth: 160 },
  {
    key: "actions",
    label: "Aktionen",
    track: "180px",
    minWidth: 180,
    headerClassName: "sr-only",
  },
];

interface Props {
  readonly className?: string;
  readonly scope: WikiScope;
  readonly page: WikiSharedContextPage;
  readonly pageHref?: string;
  readonly canRestore: boolean;
}

export const WikiSnapshotsTable = async ({
  className,
  scope,
  page,
  pageHref,
  canRestore,
}: Props) => {
  const snapshots = await getWikiPageSnapshotRows(scope, page.id);

  return (
    <div className={clsx("flex flex-col gap-4", className)}>
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-2xl font-bold">Snapshots</h1>

        <Link
          href={pageHref ?? getWikiPageRouteHref(page)}
          className="flex items-center gap-1 text-sm text-interaction-500 hover:text-interaction-300"
        >
          <FaArrowLeft className="text-xs" />
          {page.iconId && <WikiPageIcon iconId={page.iconId} />}
          {page.title}
        </Link>
      </div>

      <TableTile
        description="Snapshots entstehen automatisch, während die Seite bearbeitet wird (höchstens alle 5 Minuten); die letzten 50 werden aufbewahrt. Vor dem Wiederherstellen und Importieren wird der aktuelle Stand zusätzlich als dauerhafte Sicherung festgehalten."
        columns={COLUMNS}
        isEmpty={snapshots.length === 0}
        emptyMessage="Noch keine Snapshots."
      >
        {snapshots.map((snapshot) => (
          <SnapshotRow
            key={snapshot.id}
            snapshot={snapshot}
            canRestore={canRestore}
          />
        ))}
      </TableTile>
    </div>
  );
};

interface SnapshotRowProps {
  readonly snapshot: WikiPageSnapshotRow;
  readonly canRestore: boolean;
}

const SnapshotRow = ({ snapshot, canRestore }: SnapshotRowProps) => {
  const name = snapshot.name || "Automatischer Snapshot";

  return (
    <TRow className="h-10">
      <td className="overflow-hidden">
        <p className="truncate px-2" title={name}>
          {name}
        </p>
      </td>

      <td>
        {snapshot.kind === WikiPageSnapshotKind.MANUAL
          ? "Sicherung"
          : "Automatisch"}
      </td>

      <td>
        <p className="truncate" title={formatDate(snapshot.createdAt) ?? ""}>
          {formatDate(snapshot.createdAt)}
        </p>
      </td>

      <td className="truncate">
        <CitizenLink
          citizen={snapshot.createdBy}
          avatarSize={CitizenAvatarSize.Row}
        />
      </td>

      <td>
        {canRestore && (
          <WikiSnapshotRestoreButton snapshotId={snapshot.id} name={name} />
        )}
      </td>
    </TRow>
  );
};
