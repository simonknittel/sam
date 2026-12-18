"use client";

import { Tile } from "@/modules/common/components/Tile";
import { formatActionResult } from "@/modules/remote-control-program/utils/actionResultTexts";
import { SESSION_EXPIRED_TEXT } from "@/modules/remote-control-program/utils/remoteControlProgramTexts";
import { api } from "@/trpc/react";
import {
  ActionResult,
  GAME_ACTION_CATEGORIES,
  GAME_ACTIONS,
  type GameActionCategory,
  type GameActionName,
} from "@sam-monorepo/domain";
import { TRPCClientError } from "@trpc/client";
import { useState } from "react";
import toast from "react-hot-toast";
import { ActionButton } from "./ActionButton";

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

const ACTIONS_BY_CATEGORY = Map.groupBy(
  GAME_ACTIONS,
  (action): GameActionCategory => action.category,
);

interface Props {
  readonly ownerCitizenId: string;
}

/**
 * All actions of the Game Telemetry in the order of the game. A toast shows
 * the result of each request, and the list of the last actions shows it
 * too. Give a new `key` for a new citizen: the running requests belong to
 * one citizen.
 */
export const ActionsSection = ({ ownerCitizenId }: Props) => {
  const utils = api.useUtils();
  const [pendingActionNames, setPendingActionNames] = useState<
    ReadonlySet<string>
  >(() => new Set());

  const categories = GAME_ACTION_CATEGORIES.flatMap(
    (category: GameActionCategory) => {
      const actions = ACTIONS_BY_CATEGORY.get(category) ?? [];
      return actions.length > 0 ? [{ category, actions }] : [];
    },
  );

  const setPending = (actionName: string, isPending: boolean) =>
    setPendingActionNames((current) => {
      const next = new Set(current);
      if (isPending) next.add(actionName);
      else next.delete(actionName);
      return next;
    });

  const requestAction = async (
    actionName: GameActionName,
    holdMilliseconds: number | null,
  ) => {
    setPending(actionName, true);

    const outcome = await utils.client.remoteControlProgram.requestGameAction
      .mutate({
        owner_citizen_id: ownerCitizenId,
        action_name: actionName,
        hold_milliseconds: holdMilliseconds,
      })
      .then(
        (request) => ({
          isApplied: request.result === ActionResult.Applied,
          text: formatActionResult(request.result, request.reason),
        }),
        (error: unknown) => ({
          isApplied: false,
          text: getRequestErrorText(error),
        }),
      );

    if (outcome.isApplied) toast.success(`${actionName}: ${outcome.text}`);
    else toast.error(`${actionName}: ${outcome.text}`);
    setPending(actionName, false);
    // The log has the request, also after an error of the answer
    void utils.remoteControlProgram.listActionRequests.invalidate();
  };

  return (
    <Tile
      heading="Aktionen"
      subheading={`Alle ${GAME_ACTIONS.length} Aktionen, die das Spiel über die Game Telemetry anbietet`}
      childrenClassName="flex flex-col gap-4"
    >
      {categories.map(({ category, actions }) => (
        <section key={category} className="flex flex-col gap-2">
          <h3 className="font-mono text-sm font-bold">{category}</h3>

          <ul className="flex flex-wrap gap-2">
            {actions.map((action) => (
              <ActionButton
                key={action.name}
                action={action}
                isPending={pendingActionNames.has(action.name)}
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
