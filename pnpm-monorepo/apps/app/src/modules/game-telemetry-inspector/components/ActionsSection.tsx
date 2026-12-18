"use client";

import { TextInput } from "@/modules/common/components/form/TextInput";
import { Tile } from "@/modules/common/components/Tile";
import {
  useActionRequestLog,
  type ActionRequestEntry,
} from "@/modules/remote-control-program/components/action-log/useActionRequestLog";
import { SESSION_EXPIRED_TEXT } from "@/modules/remote-control-program/utils/remoteControlProgramTexts";
import { api } from "@/trpc/react";
import {
  GAME_ACTION_CATEGORIES,
  GAME_ACTIONS,
  type GameActionCategory,
  type GameActionName,
} from "@sam-monorepo/domain";
import { TRPCClientError } from "@trpc/client";
import { useMemo, useState } from "react";
import { ActionRow, ActionRunKind, type ActionRun } from "./ActionRow";

const REQUEST_ERROR_TEXT = "Die Aktion konnte nicht gesendet werden.";

/**
 * The procedure gives a German text for its refusals (see
 * `requestGameAction` of the tRPC router). A refusal of the remote access
 * layer or of the runtime is a result, not an error.
 */
const getRequestErrorText = (error: unknown) => {
  if (!(error instanceof TRPCClientError)) return REQUEST_ERROR_TEXT;

  const code: unknown = (error.data as { code?: unknown } | undefined)?.code;
  if (code === "UNAUTHORIZED") return SESSION_EXPIRED_TEXT;
  if (
    code === "FORBIDDEN" ||
    code === "NOT_FOUND" ||
    code === "BAD_REQUEST" ||
    code === "TOO_MANY_REQUESTS"
  )
    return error.message;
  return REQUEST_ERROR_TEXT;
};

/** The newest request of each action in the loaded pages of the log */
const getLatestLoggedRequests = (requests: readonly ActionRequestEntry[]) => {
  const latestRequests = new Map<string, ActionRequestEntry>();
  // The log has the newest requests first
  for (const request of requests)
    if (!latestRequests.has(request.actionName))
      latestRequests.set(request.actionName, request);
  return latestRequests;
};

const ACTIONS_BY_CATEGORY = Map.groupBy(
  GAME_ACTIONS,
  (action): GameActionCategory => action.category,
);

interface Props {
  readonly ownerCitizenId: string;
  /**
   * The actions that the viewer can request: all of the own citizen, else
   * the actions of the grants for actions (decision 67). The section hides
   * the other actions.
   */
  readonly actionNames: readonly string[];
}

/**
 * The actions of the Game Telemetry that the viewer can request, in the
 * order of the game, each with the result of its last request. Give a new
 * `key` for a new citizen: the results of the running requests belong to one
 * citizen.
 */
export const ActionsSection = ({ ownerCitizenId, actionNames }: Props) => {
  const utils = api.useUtils();
  const log = useActionRequestLog(ownerCitizenId);
  const [runs, setRuns] = useState<ReadonlyMap<string, ActionRun>>(
    () => new Map(),
  );
  const [search, setSearch] = useState("");

  const latestLoggedRequests = useMemo(
    () =>
      getLatestLoggedRequests(
        log.data?.pages.flatMap((page) => page.requests) ?? [],
      ),
    [log.data],
  );

  const normalizedSearch = search.trim().toLowerCase();
  const categories = GAME_ACTION_CATEGORIES.flatMap(
    (category: GameActionCategory) => {
      const actions = (ACTIONS_BY_CATEGORY.get(category) ?? []).filter(
        (action) =>
          actionNames.includes(action.name) &&
          (action.name.toLowerCase().includes(normalizedSearch) ||
            category.includes(normalizedSearch)),
      );
      return actions.length > 0 ? [{ category, actions }] : [];
    },
  );

  const setRun = (actionName: string, run: ActionRun) =>
    setRuns((currentRuns) => new Map(currentRuns).set(actionName, run));

  const requestAction = async (
    actionName: GameActionName,
    holdMilliseconds: number | null,
  ) => {
    setRun(actionName, { kind: ActionRunKind.Pending });

    const run = await utils.client.remoteControlProgram.requestGameAction
      .mutate({
        owner_citizen_id: ownerCitizenId,
        action_name: actionName,
        hold_milliseconds: holdMilliseconds,
      })
      .then(
        (request): ActionRun => ({ kind: ActionRunKind.Completed, request }),
        (error: unknown): ActionRun => ({
          kind: ActionRunKind.Failed,
          message: getRequestErrorText(error),
        }),
      );
    setRun(actionName, run);
    // The log has the request, also after an error of the answer
    void utils.remoteControlProgram.listActionRequests.invalidate();
  };

  const getRun = (actionName: string): ActionRun | null => {
    const run = runs.get(actionName);
    if (run) return run;

    const request = latestLoggedRequests.get(actionName);
    return request ? { kind: ActionRunKind.Completed, request } : null;
  };

  return (
    <Tile
      heading="Aktionen"
      subheading={
        actionNames.length < GAME_ACTIONS.length
          ? `${actionNames.length} von ${GAME_ACTIONS.length} Aktionen, die du bei diesem Citizen auslösen darfst`
          : `Alle ${GAME_ACTIONS.length} Aktionen, die das Spiel über die Game Telemetry anbietet`
      }
      childrenClassName="flex flex-col gap-6"
    >
      <div className="max-w-sm">
        <TextInput
          type="search"
          label="Suche"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="z. B. v_lights"
          className="text-sm"
        />
      </div>

      {categories.length <= 0 && (
        <p className="text-sm text-neutral-500">Keine Aktion gefunden.</p>
      )}

      {categories.map(({ category, actions }) => (
        <section
          key={category}
          className="flex flex-col gap-1 border-t border-white/10 pt-4 first-of-type:border-t-0 first-of-type:pt-0"
        >
          <h3 className="font-mono text-sm font-bold">{category}</h3>

          <ul className="divide-y divide-white/5">
            {actions.map((action) => (
              <ActionRow
                key={action.name}
                action={action}
                run={getRun(action.name)}
                onRequest={(holdMilliseconds) =>
                  void requestAction(action.name, holdMilliseconds)
                }
              />
            ))}
          </ul>
        </section>
      ))}
    </Tile>
  );
};
