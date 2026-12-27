import { Link } from "@/modules/common/components/Link";
import { TableRowAlignment, TRow } from "@/modules/common/components/Table";
import {
  TableTile,
  type TableColumn,
} from "@/modules/common/components/TableTile";
import type { EditableExternalApp } from "@sam-monorepo/application";
import { getExternalAppAdministrationHref } from "../utils/externalAppHref";
import { renderExternalAppIcon } from "../utils/externalAppIcons";
import { CreateExternalAppButton } from "./CreateExternalAppButton";
import { ExternalAppTeam } from "./ExternalAppTeam";

const COLUMNS: TableColumn[] = [
  { key: "app", label: "App", track: "minmax(200px,1fr)", minWidth: 200 },
  { key: "status", label: "Status", track: "140px", minWidth: 140 },
  { key: "features", label: "Funktionen", track: "140px", minWidth: 140 },
  {
    key: "team",
    label: "Verantwortliche",
    track: "minmax(200px,2fr)",
    minWidth: 200,
  },
];

interface Props {
  readonly apps: readonly EditableExternalApp[];
  readonly canManage: boolean;
}

export const ExternalAppsTable = ({ apps, canManage }: Props) => (
  <TableTile
    heading="Externe Apps"
    cta={canManage && <CreateExternalAppButton />}
    columns={COLUMNS}
    isEmpty={apps.length === 0}
    emptyMessage="Noch keine externen Apps."
  >
    {apps.map((app) => (
      <ExternalAppRow key={app.id} app={app} />
    ))}
  </TableTile>
);

interface ExternalAppRowProps {
  readonly app: EditableExternalApp;
}

const ExternalAppRow = ({ app }: ExternalAppRowProps) => (
  <TRow alignment={TableRowAlignment.Top} className="py-1">
    <td className="min-w-0">
      <Link
        href={getExternalAppAdministrationHref(app.id)}
        className="flex w-fit max-w-full items-center gap-2 rounded-secondary px-2 py-1 outline-offset-2 outline-interaction-700 hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-2 active:bg-white/5"
      >
        <span className="flex-none text-neutral-500" aria-hidden>
          {renderExternalAppIcon(app.icon)}
        </span>

        <span className="truncate font-bold" title={app.name}>
          {app.name}
        </span>
      </Link>
    </td>

    <td className="py-1">
      {app.isPublished ? "Veröffentlicht" : "Entwurf"}
      {app.isPublished && !app.iframe && (
        <p className="text-xs text-neutral-500">Ohne Iframe nicht sichtbar</p>
      )}
    </td>

    <td className="py-1">
      {app.iframe ? (
        "Iframe"
      ) : (
        <span className="text-neutral-500 italic">Keine</span>
      )}
    </td>

    <td className="min-w-0 py-1">
      <ExternalAppTeam team={app.team} />
    </td>
  </TRow>
);
