"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { Table, TBody, THead } from "@/modules/common/components/Table";
import { SharingPopoverLink } from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverLink";
import { BROWSER_RUNTIME_LOCATION } from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverTab";
import { toRelayLogFeedEntry } from "@/modules/remote-control-program/consumer/logFeedEntry";
import { api, type RouterInputs } from "@/trpc/react";
import { QueryErrorNote } from "./QueryErrorNote";
import { WalletLogEntryRow } from "./WalletLogEntryRow";

const COLUMNS = "140px minmax(160px, 240px) 1fr 140px";

const ERROR_TEXT = "Die Einträge konnten nicht geladen werden.";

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
  const query = api.auecWallet.readLogEntries.useInfiniteQuery(input, {
    getNextPageParam: (page) => page.nextPageCursor ?? undefined,
    enabled: hasLogEntriesAccess,
    retry: false,
  });

  const renderContent = () => {
    if (!hasLogEntriesAccess)
      return (
        <p className="py-4 text-center text-sm text-white/60">
          Die Game Logs sind nicht für dich freigegeben.
        </p>
      );

    if (query.isError && !query.data)
      return (
        <QueryErrorNote
          error={query.error}
          fallbackText={ERROR_TEXT}
          onRetry={() => void query.refetch()}
        />
      );

    const entries =
      query.data?.pages.flatMap((page) =>
        page.entries.flatMap((entry) => {
          const feedEntry = toRelayLogFeedEntry(entry);
          return feedEntry ? [feedEntry] : [];
        }),
      ) ?? [];

    return (
      <>
        <Table columns={COLUMNS} minWidth={720}>
          <THead>
            <th>Datum</th>
            <th>Typ</th>
            <th>Nachricht</th>
            <th>Environment</th>
          </THead>

          <TBody className="text-sm">
            {entries.map((entry) => (
              <WalletLogEntryRow key={entry.key} entry={entry} />
            ))}

            {query.isPending && (
              <tr className="grid">
                <td className="animate-pulse py-4 text-center text-white/60">
                  Einträge werden geladen …
                </td>
              </tr>
            )}

            {query.isSuccess && entries.length <= 0 && !query.hasNextPage && (
              <tr className="grid">
                <td className="py-4 text-center text-white/60">
                  In diesem Zeitraum gibt es keine Einträge.
                  {isOwnWallet && (
                    <>
                      {" "}
                      <SharingPopoverLink location={BROWSER_RUNTIME_LOCATION}>
                        Typen der Game Logs auswählen
                      </SharingPopoverLink>
                    </>
                  )}
                </td>
              </tr>
            )}

            {query.hasNextPage && !query.isFetchNextPageError && (
              <tr className="grid">
                <td className="flex justify-center pt-4">
                  <Button2
                    type="button"
                    variant={Button2Variant.Secondary}
                    onClick={() => void query.fetchNextPage()}
                    disabled={query.isFetchingNextPage}
                  >
                    {query.isFetchingNextPage ? "Wird geladen …" : "Mehr laden"}
                  </Button2>
                </td>
              </tr>
            )}
          </TBody>
        </Table>

        {query.isFetchNextPageError && (
          <QueryErrorNote
            error={query.error}
            fallbackText={ERROR_TEXT}
            onRetry={() => void query.fetchNextPage()}
          />
        )}
      </>
    );
  };

  return (
    <section
      aria-labelledby="auec-wallet-log-heading"
      className="flex flex-col gap-4 rounded-primary bg-secondary p-4"
    >
      <h2
        id="auec-wallet-log-heading"
        className="font-mono text-lg font-bold uppercase"
      >
        Game Logs
      </h2>

      {renderContent()}
    </section>
  );
};
