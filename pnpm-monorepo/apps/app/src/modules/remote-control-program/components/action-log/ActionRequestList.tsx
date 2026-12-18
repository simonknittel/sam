"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { LoadMoreFooter } from "@/modules/common/components/LoadMoreFooter";
import Note from "@/modules/common/components/Note";
import { RelativeDate } from "@/modules/common/components/RelativeDate";
import { ActionRequesterKind, ActionResult } from "@sam-monorepo/domain";
import clsx from "clsx";
import { useNow } from "next-intl";
import { formatActionResult } from "../../utils/actionResultTexts";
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
    return <ErrorNote onRetry={() => void query.refetch()} />;

  const requests = query.data?.pages.flatMap((page) => page.requests) ?? [];
  if (requests.length <= 0)
    return <p className="text-sm text-neutral-500">{emptyText}</p>;

  return (
    <div className="flex flex-col gap-3">
      <ul className="-my-2 divide-y divide-white/10">
        {requests.map((request) => (
          <ActionRequestListItem
            key={request.id}
            request={request}
            viewerCitizenId={viewerCitizenId}
            now={now}
          />
        ))}
      </ul>

      {query.isFetchNextPageError ? (
        <ErrorNote onRetry={() => void query.fetchNextPage()} />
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

interface ErrorNoteProps {
  readonly onRetry: () => void;
}

const ErrorNote = ({ onRetry }: ErrorNoteProps) => (
  <Note
    type="error"
    message={
      <span className="flex flex-wrap items-center gap-2">
        {ERROR_TEXT}
        <Button2
          type="button"
          variant={Button2Variant.Secondary}
          onClick={onRetry}
        >
          Erneut versuchen
        </Button2>
      </span>
    }
  />
);

interface ActionRequestListItemProps {
  readonly request: ActionRequestEntry;
  readonly viewerCitizenId: string;
  /** One clock for all entries */
  readonly now: Date;
}

const ActionRequestListItem = ({
  request,
  viewerCitizenId,
  now,
}: ActionRequestListItemProps) => {
  const isApplied = request.result === ActionResult.Applied;

  return (
    <li className="flex flex-col gap-0.5 py-2 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-mono break-all">
          {request.actionName}
          {request.holdMilliseconds !== null && (
            <span className="text-neutral-400">
              {" "}
              · {request.holdMilliseconds} ms gehalten
            </span>
          )}
        </span>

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
      </div>

      <p className={clsx(isApplied ? "text-green-500" : "text-yellow-500")}>
        {formatActionResult(request.result, request.reason)}
      </p>

      <p className="text-xs text-neutral-500">
        <Requester request={request} viewerCitizenId={viewerCitizenId} />
        {request.requesterKind === ActionRequesterKind.AiAgent && " (KI-Agent)"}
      </p>
    </li>
  );
};

interface RequesterProps {
  readonly request: ActionRequestEntry;
  readonly viewerCitizenId: string;
}

const Requester = ({ request, viewerCitizenId }: RequesterProps) => {
  if (!request.requester) return "Von einem gelöschten Citizen";
  if (request.requester.id === viewerCitizenId) return "Von dir";

  return (
    <>
      Von <CitizenLink citizen={request.requester} />
    </>
  );
};
