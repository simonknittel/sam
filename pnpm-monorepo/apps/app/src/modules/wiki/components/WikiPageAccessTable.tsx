"use client";

import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { Table, TBody, THead, TRow } from "@/modules/common/components/Table";
import { SingleRoleBadge } from "@/modules/roles/components/SingleRoleBadge";
import clsx from "clsx";
import { FaCheck } from "react-icons/fa";
import {
  WikiPageAccessReason,
  type WikiPageAccessEntry,
  type WikiPageAccessGroup,
} from "../utils/resolveWikiPageEffectivePermissions";

const COLUMNS = "minmax(0,1fr) repeat(3,5.5rem)";
/** Pixels. Below this width the role badges overlap the tier columns. */
const MIN_WIDTH = 480;

interface Props {
  readonly className?: string;
  readonly groups: readonly WikiPageAccessGroup[];
  readonly emptyLabel: string;
}

/**
 * Shows the saved state — selections in this dialog only take effect once
 * saved
 */
export const WikiPageAccessTable = ({
  className,
  groups,
  emptyLabel,
}: Props) => {
  if (groups.length === 0)
    return (
      <p className={clsx("text-sm text-neutral-400", className)}>
        {emptyLabel}
      </p>
    );

  return (
    <Table className={className} columns={COLUMNS} minWidth={MIN_WIDTH}>
      <THead>
        <th>Wer</th>
        <th className="text-center">Lesen</th>
        <th className="text-center">Bearbeiten</th>
        <th className="text-center">Verwalten</th>
      </THead>

      {groups.map((group) => (
        <AccessGroup key={group.reason} group={group} />
      ))}
    </Table>
  );
};

const groupHeading = (reason: WikiPageAccessReason) => {
  switch (reason) {
    case WikiPageAccessReason.Everybody:
    case WikiPageAccessReason.EventAudience:
      // The entries of the group already say who they are
      return null;
    case WikiPageAccessReason.SelectedRole:
      return "Ausgewählte Rollen";
    case WikiPageAccessReason.SelectedCitizen:
      return "Ausgewählte Citizens";
    case WikiPageAccessReason.Owner:
      return "Besitzer";
    case WikiPageAccessReason.Manager:
      return "Manager";
    case WikiPageAccessReason.WikiManager:
      return "Wiki-Manager";
    default:
      throw new Error(`Unknown access reason: ${reason satisfies never}`);
  }
};

interface AccessGroupProps {
  readonly group: WikiPageAccessGroup;
}

const AccessGroup = ({ group }: AccessGroupProps) => {
  const heading = groupHeading(group.reason);

  return (
    <TBody>
      {heading && (
        <tr className="grid grid-cols-(--table-columns) border-t border-white/5 pt-3 pb-1 text-left">
          <th
            scope="rowgroup"
            colSpan={4}
            className="col-span-full text-sm font-bold"
          >
            {heading}
          </th>
        </tr>
      )}

      {group.entries.map((entry) => (
        <AccessRow
          key={entry.roleId ?? entry.citizen?.id ?? entry.label}
          entry={entry}
        />
      ))}
    </TBody>
  );
};

interface AccessRowProps {
  readonly entry: WikiPageAccessEntry;
}

const AccessRow = ({ entry }: AccessRowProps) => (
  <TRow className="text-sm">
    <th
      scope="row"
      className="flex flex-wrap items-center gap-x-2 text-left font-normal"
    >
      <EntryName entry={entry} />

      {entry.note && (
        <span className="text-xs text-neutral-400">{entry.note}</span>
      )}
    </th>
    <TierCell granted={entry.canRead} />
    <TierCell granted={entry.canEdit} />
    <TierCell granted={entry.canAdmin} />
  </TRow>
);

const EntryName = ({ entry }: AccessRowProps) => {
  if (entry.roleId)
    return (
      <SingleRoleBadge
        roleId={entry.roleId}
        showPlaceholder
        className="bg-neutral-700/50"
      />
    );

  if (entry.citizen) return <CitizenLink citizen={entry.citizen} />;

  return (
    <span className="rounded-secondary bg-neutral-700/50 px-2 py-1">
      {entry.label}
    </span>
  );
};

interface TierCellProps {
  readonly granted: boolean;
}

const TierCell = ({ granted }: TierCellProps) => (
  <td className="flex justify-center">
    {granted ? (
      <>
        <FaCheck aria-hidden className="text-green-500" />
        <span className="sr-only">Ja</span>
      </>
    ) : (
      <>
        <span aria-hidden className="text-neutral-500">
          –
        </span>
        <span className="sr-only">Nein</span>
      </>
    )}
  </td>
);
