import { api } from "@/trpc/react";
import { ActionResult, type GameActionName } from "@sam-monorepo/domain";
import { TRPCClientError } from "@trpc/client";
import { useState } from "react";
import toast from "react-hot-toast";
import { formatActionResult } from "../utils/actionResultTexts";
import { SESSION_EXPIRED_TEXT } from "../utils/remoteControlProgramTexts";

const REQUEST_ERROR_TEXT = "Die Aktion konnte nicht gesendet werden.";

const NO_PENDING_ACTION_NAMES: ReadonlySet<string> = new Set();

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

export interface GameActionRequest {
  readonly ownerCitizenId: string;
  readonly actionName: GameActionName;
  readonly holdMilliseconds: number | null;
}

interface Options {
  /** Without it, only a failed action shows a toast */
  readonly hasSuccessToast?: boolean;
  /** The name of the action in the toasts. Without it, the name of the game. */
  readonly getActionLabel?: (request: GameActionRequest) => string;
}

export interface GameActionRequestOptions {
  /** False: the caller tells the user about the result */
  readonly hasToast?: boolean;
}

/** The requests of the game actions. A toast shows the result. */
export const useGameActionRequests = ({
  hasSuccessToast = false,
  getActionLabel,
}: Options = {}) => {
  const utils = api.useUtils();
  const [pendingActionNames, setPendingActionNames] = useState<
    ReadonlyMap<string, ReadonlySet<string>>
  >(() => new Map());

  const setPending = (
    { ownerCitizenId, actionName }: GameActionRequest,
    isPending: boolean,
  ) =>
    setPendingActionNames((current) => {
      const actionNames = new Set(current.get(ownerCitizenId));
      if (isPending) actionNames.add(actionName);
      else actionNames.delete(actionName);

      const next = new Map(current);
      if (actionNames.size > 0) next.set(ownerCitizenId, actionNames);
      else next.delete(ownerCitizenId);
      return next;
    });

  /** Resolves to true when the game applied the action. It never rejects. */
  const requestAction = async (
    request: GameActionRequest,
    { hasToast = true }: GameActionRequestOptions = {},
  ) => {
    setPending(request, true);

    const outcome = await utils.client.remoteControlProgram.requestGameAction
      .mutate({
        owner_citizen_id: request.ownerCitizenId,
        action_name: request.actionName,
        hold_milliseconds: request.holdMilliseconds,
      })
      .then(
        (actionRequest) => ({
          isApplied: actionRequest.result === ActionResult.Applied,
          text: formatActionResult(actionRequest.result, actionRequest.reason),
        }),
        (error: unknown) => ({
          isApplied: false,
          text: getRequestErrorText(error),
        }),
      );

    if (hasToast) {
      const text = `${getActionLabel?.(request) ?? request.actionName}: ${outcome.text}`;
      if (!outcome.isApplied) toast.error(text);
      else if (hasSuccessToast) toast.success(text);
    }

    setPending(request, false);
    // The log has the request, also after an error of the answer
    void utils.remoteControlProgram.listActionRequests.invalidate();
    return outcome.isApplied;
  };

  return {
    /** The actions of the citizen whose request runs */
    getPendingActionNames: (ownerCitizenId: string) =>
      pendingActionNames.get(ownerCitizenId) ?? NO_PENDING_ACTION_NAMES,
    requestAction,
  };
};
