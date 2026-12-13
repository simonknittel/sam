import {
  TableTile,
  type TableColumn,
} from "@/modules/common/components/TableTile";
import { Tooltip } from "@/modules/common/components/Tooltip";
import {
  compareBy,
  searchAndSortList,
  SortOrder,
  type SortComparators,
} from "@/modules/common/utils/searchAndSortList";
import { getVisibleRoles } from "@/modules/roles/utils/getRoles";
import type {
  EventDetails,
  ResolvedEventParticipant,
} from "@sam-monorepo/application";
import type { SearchParams } from "nuqs/server";
import { FaInfoCircle } from "react-icons/fa";
import {
  participantListFilters,
  ParticipantsTableSort,
} from "../utils/participantListFilters";
import { AddEventParticipants } from "./AddEventParticipants";
import { ParticipantsTableRow } from "./ParticipantsTableRow";

const DATE_COLUMN_WIDTH = 160;

const CITIZEN_COLUMN: TableColumn = {
  key: "citizen",
  label: "Citizen",
  track: "160px",
  minWidth: 160,
};

const COMMENT_COLUMN: TableColumn = {
  key: "comment",
  label: "Kommentar",
  track: "240px",
  minWidth: 240,
};

const ROLES_COLUMN: TableColumn = {
  key: "roles",
  label: "Rollen/Zertifikate",
  track: "minmax(200px,1fr)",
  minWidth: 200,
};

const ACTIONS_COLUMN: TableColumn = {
  key: "actions",
  label: "Aktionen",
  track: "32px",
  minWidth: 32,
  headerClassName: "sr-only",
};

const getJoinedAtColumn = (isAppEvent: boolean): TableColumn => ({
  key: "joinedAt",
  label: isAppEvent ? (
    "Zugesagt am"
  ) : (
    <span className="flex items-center gap-2">
      Zugesagt am
      <Tooltip
        triggerChildren={<FaInfoCircle />}
        contentClassName="font-sans whitespace-normal normal-case"
      >
        Auf etwa 4 Minuten genau
      </Tooltip>
    </span>
  ),
  track: `${DATE_COLUMN_WIDTH}px`,
  minWidth: DATE_COLUMN_WIDTH,
});

const getHandle = ({ citizen }: ResolvedEventParticipant) => citizen.handle;
const getJoinedAt = ({ participant }: ResolvedEventParticipant) =>
  participant?.createdAt;

const COMPARATORS: SortComparators<
  ResolvedEventParticipant,
  ParticipantsTableSort
> = {
  [ParticipantsTableSort.CitizenAscending]: compareBy(
    getHandle,
    SortOrder.Ascending,
  ),
  [ParticipantsTableSort.CitizenDescending]: compareBy(
    getHandle,
    SortOrder.Descending,
  ),
  [ParticipantsTableSort.JoinedAtAscending]: compareBy(
    getJoinedAt,
    SortOrder.Ascending,
  ),
  [ParticipantsTableSort.JoinedAtDescending]: compareBy(
    getJoinedAt,
    SortOrder.Descending,
  ),
};

interface Props {
  readonly className?: string;
  readonly event: Pick<EventDetails, "id">;
  readonly participants: readonly ResolvedEventParticipant[];
  readonly isAppEvent: boolean;
  readonly canManageParticipants: boolean;
  readonly searchParams: Promise<SearchParams>;
}

export const ParticipantsTableTile = async ({
  className,
  event,
  participants,
  isAppEvent,
  canManageParticipants,
  searchParams,
}: Props) => {
  const [filters, visibleRoles] = await Promise.all([
    participantListFilters.load(searchParams),
    getVisibleRoles(),
  ]);
  const { role, sort } = filters;

  /**
   * Only the roles that the row shows match, thus a role that the viewer
   * cannot see selects no participant
   */
  const visibleRoleIds = new Set(
    visibleRoles.map((visibleRole) => visibleRole.id),
  );
  const selectedRoleIds = new Set(role);
  const hasRoleFilter = selectedRoleIds.size > 0;

  const shownParticipants = searchAndSortList(participants, {
    filter: ({ citizen }) =>
      !hasRoleFilter ||
      citizen.roleAssignments.some(
        (assignment) =>
          visibleRoleIds.has(assignment.roleId) &&
          selectedRoleIds.has(assignment.roleId),
      ),
    compare: COMPARATORS[sort],
  });

  const columns = [
    CITIZEN_COLUMN,
    getJoinedAtColumn(isAppEvent),
    isAppEvent && COMMENT_COLUMN,
    ROLES_COLUMN,
    canManageParticipants && ACTIONS_COLUMN,
  ].filter((column) => column !== false);

  return (
    <TableTile
      className={className}
      heading={
        <span className="flex items-center gap-2">
          {hasRoleFilter
            ? `Teilnehmer (${shownParticipants.length} von ${participants.length})`
            : `Teilnehmer (${participants.length})`}
          {!isAppEvent && (
            <Tooltip triggerChildren={<FaInfoCircle />}>
              Es werden nur Discord-Anmeldungen mit einem Spynet-Eintrag
              angezeigt.
            </Tooltip>
          )}
        </span>
      }
      cta={
        canManageParticipants ? (
          <AddEventParticipants eventId={event.id} />
        ) : null
      }
      columns={columns}
      isEmpty={shownParticipants.length === 0}
      emptyMessage={
        isAppEvent
          ? "Bisher hat sich niemand angemeldet."
          : "Zu den gemeldeten Teilnehmern gibt es keine Spynet-Einträge."
      }
      activeFilters={
        participants.length > 0
          ? participantListFilters.getActiveFilters(filters)
          : null
      }
      filteredEmptyMessage="Keine Teilnehmer für diese Filter."
    >
      {shownParticipants.map((resolvedParticipant) => (
        <ParticipantsTableRow
          key={resolvedParticipant.citizen.id}
          eventId={event.id}
          resolvedParticipant={resolvedParticipant}
          showCommentColumn={isAppEvent}
          showRemoveButton={canManageParticipants}
        />
      ))}
    </TableTile>
  );
};
