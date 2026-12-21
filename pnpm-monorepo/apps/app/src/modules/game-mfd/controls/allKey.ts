import type { GameActionName } from "@sam-monorepo/domain";
import { GameConnectionStatus } from "../runtime/gameConnectionStatus";
import type { PlayerStatusState } from "../runtime/usePlayerStatusState";
import { readAction } from "./gameControls";
import { getRequestedActionName } from "./keyAction";
import { isActionInactive } from "./vehicleActions";

/** One listed citizen of a group widget, as the ALL key sees it */
export interface AllKeyCitizen {
  readonly citizenId: string;
  readonly status: GameConnectionStatus;
  /** A grant for actions of the citizen names the action */
  readonly canRequestAction: (actionName: GameActionName) => boolean;
  readonly playerStatus: PlayerStatusState | null;
}

export interface AllKeyRequest {
  readonly citizenId: string;
  readonly actionName: GameActionName;
}

export interface AllKeyPress {
  /** The citizens for whom the key works */
  readonly targetIds: readonly string[];
  /**
   * True when all targets with a known position have the position of the
   * action. Null without such a target: a press changes no known position.
   */
  readonly isOn: boolean | null;
  readonly requests: readonly AllKeyRequest[];
}

/**
 * The press of the ALL key of an action: the targets and the requests. A
 * target is a listed citizen for whom a single key of the action works, and
 * gets the action of that key. A key that switches a known state sends one
 * position to all targets: off when all targets have it on, else on. For this
 * key, a citizen with an unknown position is not a target, because its toggle
 * is a guess. A target with the wanted position gets no request.
 */
export const planAllKeyPress = (
  actionName: GameActionName,
  holdMilliseconds: number | null,
  citizens: readonly AllKeyCitizen[],
): AllKeyPress => {
  const readings = citizens.flatMap(
    ({ citizenId, status, canRequestAction, playerStatus }) => {
      if (
        status !== GameConnectionStatus.Live ||
        isActionInactive(actionName, playerStatus)
      )
        return [];

      const reading = readAction(actionName, playerStatus);
      const requestedActionName = getRequestedActionName({
        actionName,
        holdMilliseconds,
        reading,
        canRequestAction,
      });
      return requestedActionName === null
        ? []
        : [
            {
              citizenId,
              isInEffect: reading?.isInEffect ?? null,
              requestedActionName,
            },
          ];
    },
  );
  const toRequest = ({
    citizenId,
    requestedActionName,
  }: (typeof readings)[number]): AllKeyRequest => ({
    citizenId,
    actionName: requestedActionName,
  });

  const control = readAction(actionName, null);
  if (holdMilliseconds !== null || control === null)
    return {
      targetIds: readings.map(({ citizenId }) => citizenId),
      isOn: null,
      requests: readings.map(toRequest),
    };

  const targets = control.isToggle
    ? readings.filter(({ isInEffect }) => isInEffect !== null)
    : readings;
  const knownTargets = targets.filter(({ isInEffect }) => isInEffect !== null);
  const isOn =
    knownTargets.length > 0
      ? knownTargets.every(({ isInEffect }) => isInEffect === true)
      : null;
  const isSwitchedOff = control.isToggle && isOn === true;

  return {
    targetIds: targets.map(({ citizenId }) => citizenId),
    isOn,
    requests: targets
      .filter(({ isInEffect }) => isSwitchedOff || isInEffect !== true)
      .map(toRequest),
  };
};
