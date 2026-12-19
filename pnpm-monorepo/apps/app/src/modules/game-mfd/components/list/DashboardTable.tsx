"use client";

import { CreateFormId } from "@/modules/apps/utils/types";
import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { useOpenCreateForm } from "@/modules/common/components/CreateContext";
import { Link } from "@/modules/common/components/Link";
import { SmallBadge } from "@/modules/common/components/SmallBadge";
import { TRow } from "@/modules/common/components/Table";
import {
  TableTile,
  type TableColumn,
} from "@/modules/common/components/TableTile";
import { formatDate } from "@/modules/common/utils/formatDate";
import type { GameMfdDashboardListEntry } from "@sam-monorepo/application";
import { FaPlus, FaRegCopy, FaTrash } from "react-icons/fa";
import { getGameMfdDashboardPath } from "../../utils/gameMfdPaths";
import { DeleteDashboardButton } from "../DeleteDashboardButton";
import { DuplicateDashboardButton } from "../DuplicateDashboardButton";

const NAME_COLUMN: TableColumn = {
  key: "name",
  label: "Name",
  track: "minmax(160px,2fr)",
  minWidth: 160,
};
const OWNER_COLUMN: TableColumn = {
  key: "owner",
  label: "Besitzer",
  track: "minmax(140px,1fr)",
  minWidth: 140,
};
const SHARING_COLUMN: TableColumn = {
  key: "sharing",
  label: "Freigabe",
  track: "100px",
  minWidth: 100,
};
const UPDATED_AT_COLUMN: TableColumn = {
  key: "updatedAt",
  label: "Aktualisiert",
  track: "140px",
  minWidth: 140,
};
const ACTIONS_COLUMN: TableColumn = {
  key: "actions",
  label: "Aktionen",
  track: "72px",
  minWidth: 72,
  headerClassName: "sr-only",
};

interface Props {
  readonly heading: string;
  readonly dashboards: readonly GameMfdDashboardListEntry[];
  readonly showsCreateButton?: boolean;
  readonly showsOwner?: boolean;
  readonly showsSharing?: boolean;
}

export const DashboardTable = ({
  heading,
  dashboards,
  showsCreateButton = false,
  showsOwner = false,
  showsSharing = false,
}: Props) => {
  const openCreateForm = useOpenCreateForm(CreateFormId.GameMfdDashboard);

  return (
    <TableTile
      heading={heading}
      cta={
        showsCreateButton &&
        openCreateForm && (
          <Button2 type="button" onClick={openCreateForm}>
            <FaPlus />
            Anlegen
          </Button2>
        )
      }
      columns={[
        NAME_COLUMN,
        ...(showsOwner ? [OWNER_COLUMN] : []),
        ...(showsSharing ? [SHARING_COLUMN] : []),
        UPDATED_AT_COLUMN,
        ACTIONS_COLUMN,
      ]}
      isEmpty={dashboards.length <= 0}
      emptyMessage="Noch keine Dashboards."
    >
      {dashboards.map((dashboard) => (
        <TRow key={dashboard.id} className="py-2">
          {/* Stretched so the link's `after` below covers the cell's full height */}
          <td className="relative flex min-w-0 items-center self-stretch">
            <Link
              href={getGameMfdDashboardPath(dashboard.id)}
              title={dashboard.name}
              className="block truncate text-interaction-500 after:absolute after:inset-0 hover:underline focus-visible:underline active:text-interaction-300"
            >
              {dashboard.name}
            </Link>
          </td>

          {showsOwner && (
            <td className="min-w-0 text-sm">
              <CitizenLink citizen={dashboard.owner} className="truncate" />
            </td>
          )}

          {showsSharing && (
            <td className="min-w-0 text-sm">
              <SmallBadge value={dashboard.isShared ? "Geteilt" : "Privat"} />
            </td>
          )}

          <td className="min-w-0 text-sm">{formatDate(dashboard.updatedAt)}</td>

          <td className="flex items-center gap-1">
            <DuplicateDashboardButton
              dashboard={dashboard}
              trigger={
                <Button2
                  type="button"
                  variant={Button2Variant.IconOnly}
                  tooltip="Duplizieren"
                >
                  <FaRegCopy />
                </Button2>
              }
            />

            {dashboard.permissions.canManage && (
              <DeleteDashboardButton
                dashboard={dashboard}
                trigger={(isPending) => (
                  <Button2
                    type="submit"
                    variant={Button2Variant.IconOnly}
                    tooltip="Löschen"
                    disabled={isPending}
                  >
                    {isPending ? <AsciiSpinner /> : <FaTrash />}
                  </Button2>
                )}
              />
            )}
          </td>
        </TRow>
      ))}
    </TableTile>
  );
};
