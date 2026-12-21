"use client";

import { BreakableName } from "@/modules/common/components/BreakableName";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { LoadMoreFooter } from "@/modules/common/components/LoadMoreFooter";
import { RelativeDate } from "@/modules/common/components/RelativeDate";
import { ActionRequesterKind, ActionResult } from "@sam-monorepo/domain";
import clsx from "clsx";
import { useNow } from "next-intl";
import { formatActionResult } from "../../utils/actionResultTexts";
import { QueryErrorNote } from "../QueryErrorNote";
import {
  useActionRequestLog,
  type ActionRequestEntry,
} from "./useActionRequestLog";

/** The ages of the entries change each few seconds after a request */
const CLOCK_INTERVAL_MILLISECONDS = 10_000;

const ERROR_TEXT = "Die Aktionen konnten nicht geladen werden.";

interface Props {
  /**
   * The owner of the game. The own citizen: all requests to the own game.
   * A different citizen: only the own requests to this citizen.
   */
  readonly ownerCitizenId: string;
  readonly viewerCitizenId: string;
  readonly emptyText: string;
}

/**
 * The newest action requests of the action log (see "Action log" of
 * `docs/architecture/remote-control-program/README.md`), with "Mehr laden"
 */
export const ActionRequestList = ({
  ownerCitizenId,
  viewerCitizenId,
  emptyText,
}: Props) => {
  const now = useNow({ updateInterval: CLOCK_INTERVAL_MILLISECONDS });
  const query = useActionRequestLog(ownerCitizenId);

  if (query.isPending)
    return (
      <p className="animate-pulse text-sm text-neutral-500">
        Aktionen werden geladen …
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

  const requests = query.data?.pages.flatMap((page) => page.requests) ?? [];
  if (requests.length <= 0)
    return <p className="text-sm text-neutral-500">{emptyText}</p>;

  return (
    <div className="flex flex-col gap-3">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-neutral-500">
            <th scope="col" className="pr-3 pb-1 font-normal">
              Aktion
            </th>
            <th scope="col" className="pr-3 pb-1 font-normal">
              Ergebnis
            </th>
            <th scope="col" className="pr-3 pb-1 font-normal">
              Von
            </th>
            <th scope="col" className="pb-1 text-right font-normal">
              Wann
            </th>
          </tr>
        </thead>

        <tbody>
          {requests.map((request) => (
            <ActionRequestRow
              key={request.id}
              request={request}
              viewerCitizenId={viewerCitizenId}
              now={now}
            />
          ))}
        </tbody>
      </table>

      {query.isFetchNextPageError ? (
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
      )}
    </div>
  );
};

interface ActionRequestRowProps {
  readonly request: ActionRequestEntry;
  readonly viewerCitizenId: string;
  /** One clock for all entries */
  readonly now: Date;
}

const ActionRequestRow = ({
  request,
  viewerCitizenId,
  now,
}: ActionRequestRowProps) => {
  const isApplied = request.result === ActionResult.Applied;

  return (
    <tr className="border-t border-white/10 align-top">
      <td className="py-1 pr-3 font-mono wrap-break-word">
        <BreakableName name={request.actionName} />
        {request.holdMilliseconds !== null && (
          <span className="block text-xs text-neutral-400">
            Hold {request.holdMilliseconds} ms
          </span>
        )}
      </td>

      <td
        className={clsx(
          "py-1 pr-3",
          isApplied ? "text-green-500" : "text-yellow-500",
        )}
      >
        {formatActionResult(request.result, request.reason)}
      </td>

      <td className="py-1 pr-3 text-neutral-400">
        <Requester request={request} viewerCitizenId={viewerCitizenId} />
        {request.requesterKind === ActionRequesterKind.AiAgent && " (KI-Agent)"}
      </td>

      <td className="py-1 text-right whitespace-nowrap">
        <RelativeDate
          date={request.requestedAt}
          // The clock ticks every 10 seconds: a newer request is "jetzt", not in the future
          now={
            new Date(request.requestedAt) > now
              ? new Date(request.requestedAt)
              : now
          }
          className="text-xs text-neutral-500"
        />
      </td>
    </tr>
  );
};

interface RequesterProps {
  readonly request: ActionRequestEntry;
  readonly viewerCitizenId: string;
}

const Requester = ({ request, viewerCitizenId }: RequesterProps) => {
  if (!request.requester) return "Gelöschter Citizen";
  if (request.requester.id === viewerCitizenId) return "Du";

  return <CitizenLink citizen={request.requester} />;
};
