import { TRow } from "@/modules/common/components/Table";
import {
  TableTile,
  type TableColumn,
} from "@/modules/common/components/TableTile";
import { formatDate } from "@/modules/common/utils/formatDate";
import type { AuditEventOutput } from "@sam-monorepo/application";
import { type SearchParams } from "nuqs/server";
import { getAuditEvents } from "../queries/getAuditEvents";
import { getSystemLogFilterChoices } from "../queries/getSystemLogFilterChoices";
import { getAuditEventMessage } from "../utils/getAuditEventMessage";
import { getClientLabel } from "../utils/getClientLabel";
import { systemLogFilters } from "../utils/systemLogFilters";

const COLUMNS: TableColumn[] = [
  { key: "date", label: "Date", track: "150px", minWidth: 150 },
  { key: "type", label: "Type", track: "250px", minWidth: 250 },
  { key: "user", label: "User", track: "150px", minWidth: 150 },
  { key: "client", label: "Client", track: "150px", minWidth: 150 },
  { key: "message", label: "Message", track: "1fr", minWidth: 226 },
];

/**
 * An event from before the authentication service has no client, only the
 * origin
 */
const getClient = ({ client, triggered_via_mcp }: AuditEventOutput) => {
  if (client)
    return getClientLabel({
      name: client.name,
      customName: client.custom_name,
    });

  return triggered_via_mcp ? "MCP" : undefined;
};

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const SystemLogTable = async ({ className, searchParams }: Props) => {
  const filters = await systemLogFilters.load(
    searchParams,
    await getSystemLogFilterChoices(),
  );
  const {
    type,
    createdById,
    connectionId,
    cursor,
    direction,
    volume,
    origin,
    access,
    period,
  } = filters;
  const { from, to } = period;

  const { events, nextCursor, prevCursor } = await getAuditEvents(
    type,
    createdById,
    cursor,
    direction,
    volume,
    origin,
    access,
    from,
    to,
    connectionId,
  );

  const isLastPage = !nextCursor;

  return (
    <TableTile
      className={className}
      columns={COLUMNS}
      isEmpty={events.length === 0}
      emptyMessage="Bisher wurden keine Ereignisse aufgezeichnet."
      activeFilters={systemLogFilters.getActiveFilters(filters)}
      filteredEmptyMessage="Keine Ereignisse für diese Filter."
      pagination={{ nextCursor, prevCursor }}
      bodyClassName="text-sm"
      footer={
        isLastPage &&
        events.length > 0 && (
          <p className="text-center text-sm text-neutral-500">
            Es werden nur Ereignisse ab dem 22. März 2026 angezeigt.
          </p>
        )
      }
    >
      {events.map((event) => {
        const message = getAuditEventMessage(event.type, event.data);
        const createdBy = event.created_by?.name || event.created_by?.user_id;
        const client = getClient(event);

        return (
          <TRow key={event.id} className="h-8">
            <td>{formatDate(new Date(event.created_at))}</td>

            <td
              title={event.type}
              className="truncate font-mono text-neutral-400"
            >
              {event.type}
            </td>

            <td title={createdBy} className="truncate">
              {createdBy}
            </td>

            <td title={client} className="truncate">
              {client}
            </td>

            <td title={message} className="truncate">
              {message}
            </td>
          </TRow>
        );
      })}
    </TableTile>
  );
};
