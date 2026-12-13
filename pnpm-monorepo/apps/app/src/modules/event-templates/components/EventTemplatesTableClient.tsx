"use client";

import { CreateFormId } from "@/modules/apps/utils/types";
import { Button2 } from "@/modules/common/components/Button2";
import { useOpenCreateForm } from "@/modules/common/components/CreateContext";
import {
  TableTile,
  type TableColumn,
} from "@/modules/common/components/TableTile";
import type { ActiveListFilters } from "@/modules/common/utils/listFilters";
import type { EventTemplateListEntry } from "@sam-monorepo/application";
import { FaPlus } from "react-icons/fa";
import { EventTemplateRow } from "./EventTemplateRow";

const OWNER_COLUMN: TableColumn = {
  key: "owner",
  label: "Besitzer",
  track: "minmax(140px,1fr)",
  minWidth: 140,
};

const COLUMNS: TableColumn[] = [
  { key: "name", label: "Name", track: "minmax(200px,2fr)", minWidth: 200 },
  { key: "sharing", label: "Freigabe", track: "120px", minWidth: 120 },
  { key: "updatedAt", label: "Aktualisiert", track: "160px", minWidth: 160 },
  {
    key: "actions",
    label: "Aktionen",
    track: "80px",
    minWidth: 80,
    headerClassName: "sr-only",
  },
];

interface Props {
  readonly entries: readonly EventTemplateListEntry[];
  readonly showOwner: boolean;
  /**
   * `event;create` — which not every viewer of the list holds, and which
   * creating, using and duplicating a template all end in.
   */
  readonly canCreate: boolean;
  readonly activeFilters: ActiveListFilters | null;
}

export const EventTemplatesTableClient = ({
  entries,
  showOwner,
  canCreate,
  activeFilters,
}: Props) => {
  const openCreateForm = useOpenCreateForm(CreateFormId.EventTemplate);

  const columns = showOwner
    ? [COLUMNS[0], OWNER_COLUMN, ...COLUMNS.slice(1)]
    : COLUMNS;

  return (
    <TableTile
      heading="Vorlagen"
      cta={
        openCreateForm && (
          <Button2 type="button" onClick={openCreateForm}>
            <FaPlus />
            Anlegen
          </Button2>
        )
      }
      columns={columns}
      isEmpty={entries.length === 0}
      emptyMessage="Es gibt noch keine Event-Vorlage."
      activeFilters={activeFilters}
      filteredEmptyMessage="Keine Event-Vorlagen für diese Filter."
    >
      {entries.map((entry) => (
        <EventTemplateRow
          key={entry.template.id}
          entry={entry}
          showOwner={showOwner}
          canCreate={canCreate}
        />
      ))}
    </TableTile>
  );
};
