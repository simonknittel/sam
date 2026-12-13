import { CitizenAvatarSize } from "@/modules/common/components/CitizenAvatarSize";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { TableRowAlignment, TRow } from "@/modules/common/components/Table";
import {
  TableTile,
  type TableColumn,
} from "@/modules/common/components/TableTile";
import { formatDate } from "@/modules/common/utils/formatDate";
import { type SearchParams } from "nuqs/server";
import { getManualNotifications } from "../queries/getManualNotifications";
import { manualNotificationListFilters } from "../utils/manualNotificationListFilters";
import { ManualNotificationReceivers } from "./ManualNotificationReceivers";

const COLUMNS: TableColumn[] = [
  { key: "sentAt", label: "Gesendet", track: "150px", minWidth: 150 },
  { key: "sender", label: "Von", track: "150px", minWidth: 150 },
  { key: "title", label: "Titel", track: "200px", minWidth: 200 },
  { key: "body", label: "Text", track: "1fr", minWidth: 200 },
  {
    key: "receivers",
    label: "Empfänger",
    track: "minmax(250px,1fr)",
    minWidth: 250,
  },
];

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const ManualNotificationsTable = async ({
  className,
  searchParams,
}: Props) => {
  const filters = await manualNotificationListFilters.load(searchParams);
  const {
    search,
    period: { from, to },
    cursor,
    direction,
  } = filters;

  const { notifications, nextCursor, prevCursor } =
    await getManualNotifications(search, cursor, direction, from, to);

  return (
    <TableTile
      className={className}
      columns={COLUMNS}
      isEmpty={notifications.length === 0}
      emptyMessage="Es wurden bisher keine Benachrichtigungen gesendet."
      activeFilters={manualNotificationListFilters.getActiveFilters(filters)}
      filteredEmptyMessage="Keine Benachrichtigungen für diese Filter."
      pagination={{ nextCursor, prevCursor }}
      bodyClassName="text-sm"
    >
      {notifications.map((notification) => (
        <TRow key={notification.id} alignment={TableRowAlignment.Top}>
          <td className="leading-8">
            {formatDate(new Date(notification.created_at))}
          </td>

          <td className="truncate leading-8">
            <CitizenLink
              citizen={notification.created_by}
              avatarSize={CitizenAvatarSize.Row}
            />
          </td>

          <td title={notification.title} className="truncate leading-8">
            {notification.title}
          </td>

          <td title={notification.body} className="truncate leading-8">
            {notification.body}
          </td>

          <td>
            <ManualNotificationReceivers notification={notification} />
          </td>
        </TRow>
      ))}
    </TableTile>
  );
};
