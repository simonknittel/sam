import { api } from "@/trpc/react";
import { ActionResult, type GameActionName } from "@sam-monorepo/domain";
import { TRPCClientError } from "@trpc/client";
import { useState } from "react";
import toast from "react-hot-toast";
import { formatActionResult } from "../utils/actionResultTexts";
import { SESSION_EXPIRED_TEXT } from "../utils/remoteControlProgramTexts";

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

interface Options {
  readonly ownerCitizenId: string;
  /** Without it, only a failed action shows a toast */
  readonly hasSuccessToast?: boolean;
  /** The name of the action in the toasts. Without it, the name of the game. */
  readonly getActionLabel?: (actionName: GameActionName) => string;
}

/**
 * The requests of the game actions of one citizen. A toast shows the result.
 * Give a new `key` to the component for a new citizen: the running requests
 * belong to one citizen.
 */
export const useGameActionRequests = ({
  ownerCitizenId,
  hasSuccessToast = false,
  getActionLabel,
}: Options) => {
  const utils = api.useUtils();
  const [pendingActionNames, setPendingActionNames] = useState<
    ReadonlySet<string>
  >(() => new Set());

  const setPending = (actionName: string, isPending: boolean) =>
    setPendingActionNames((current) => {
      const next = new Set(current);
      if (isPending) next.add(actionName);
      else next.delete(actionName);
      return next;
    });

  /** Resolves to true when the game applied the action. It never rejects. */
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

    const text = `${getActionLabel?.(actionName) ?? actionName}: ${outcome.text}`;
    if (!outcome.isApplied) toast.error(text);
    else if (hasSuccessToast) toast.success(text);

    setPending(actionName, false);
    // The log has the request, also after an error of the answer
    void utils.remoteControlProgram.listActionRequests.invalidate();
    return outcome.isApplied;
  };

  return { pendingActionNames, requestAction };
};
