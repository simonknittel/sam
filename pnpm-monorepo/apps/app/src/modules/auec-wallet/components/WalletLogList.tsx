"use client";

import { LoadMoreFooter } from "@/modules/common/components/LoadMoreFooter";
import {
  TableTile,
  type TableColumn,
} from "@/modules/common/components/TableTile";
import { Tile } from "@/modules/common/components/Tile";
import { SharingPopoverLink } from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverLink";
import { BROWSER_RUNTIME_LOCATION } from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverTab";
import { toRelayLogFeedEntry } from "@/modules/remote-control-program/consumer/logFeedEntry";
import { api, type RouterInputs } from "@/trpc/react";
import { useId } from "react";
import { QueryErrorNote } from "./QueryErrorNote";
import { WalletLogEntryRow } from "./WalletLogEntryRow";

const COLUMNS: TableColumn[] = [
  { key: "date", label: "Datum", track: "140px", minWidth: 140 },
  { key: "type", label: "Typ", track: "minmax(160px, 240px)", minWidth: 160 },
  { key: "message", label: "Nachricht", track: "1fr", minWidth: 132 },
  { key: "environment", label: "Environment", track: "140px", minWidth: 140 },
];

const ERROR_TEXT = "Die Einträge konnten nicht geladen werden.";

const HEADING = "Game Logs";

interface Props {
  readonly input: Omit<RouterInputs["auecWallet"]["readLogEntries"], "cursor">;
  readonly isOwnWallet: boolean;
  /** False: a different owner gives the viewer no log entries */
  readonly hasLogEntriesAccess: boolean;
}

/** The log entries of the aUEC types in the range, newest first */
export const WalletLogList = ({
  input,
  isOwnWallet,
  hasLogEntriesAccess,
}: Props) => {
  const headingId = useId();

  const query = api.auecWallet.readLogEntries.useInfiniteQuery(input, {
    getNextPageParam: (page) => page.nextPageCursor ?? undefined,
    enabled: hasLogEntriesAccess,
    retry: false,
  });

  if (query.isError && !query.data)
    return (
      <Tile heading={HEADING} headingId={headingId}>
        <QueryErrorNote
          error={query.error}
          fallbackText={ERROR_TEXT}
          onRetry={() => void query.refetch()}
        />
      </Tile>
    );

  const entries =
    query.data?.pages.flatMap((page) =>
      page.entries.flatMap((entry) => {
        const feedEntry = toRelayLogFeedEntry(entry);
        return feedEntry ? [feedEntry] : [];
      }),
    ) ?? [];

  return (
    <TableTile
      heading={HEADING}
      headingId={headingId}
      columns={COLUMNS}
      isEmpty={
        !hasLogEntriesAccess ||
        (query.isSuccess && entries.length <= 0 && !query.hasNextPage)
      }
      emptyMessage={
        hasLogEntriesAccess ? (
          <>
            In diesem Zeitraum gibt es keine Einträge.
            {isOwnWallet && (
              <>
                {" "}
                <SharingPopoverLink location={BROWSER_RUNTIME_LOCATION}>
                  Typen der Game Logs auswählen
                </SharingPopoverLink>
              </>
            )}
          </>
        ) : (
          "Die Game Logs sind nicht für dich freigegeben."
        )
      }
      bodyClassName="text-sm"
      footer={
        query.isFetchNextPageError ? (
          <QueryErrorNote
            error={query.error}
            fallbackText={ERROR_TEXT}
            onRetry={() => void query.fetchNextPage()}
          />
        ) : (
          query.hasNextPage && (
            <LoadMoreFooter
              isLoading={query.isFetchingNextPage}
              onLoadMore={() => void query.fetchNextPage()}
            />
          )
        )
      }
    >
      {entries.map((entry) => (
        <WalletLogEntryRow key={entry.key} entry={entry} />
      ))}

      {query.isPending && (
        <tr className="grid">
          <td className="animate-pulse py-4 text-center text-neutral-500">
            Einträge werden geladen …
          </td>
        </tr>
      )}
    </TableTile>
  );
};
