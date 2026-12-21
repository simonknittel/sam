import type { GameActionName } from "@sam-monorepo/domain";
import { GameConnectionStatus } from "../runtime/gameConnectionStatus";
import type { PlayerStatusState } from "../runtime/usePlayerStatusState";
import { readAction } from "./gameControls";
import { getRequestedActionName } from "./keyAction";
import { isActionInactive } from "./vehicleActions";

/** One listed citizen of a group widget, as the ALL key sees it */
export interface AllKeyCitizen {
  readonly status: GameConnectionStatus;
  /** A grant for actions of the citizen names the action */
  readonly canRequestAction: (actionName: GameActionName) => boolean;
  readonly playerStatus: PlayerStatusState | null;
}

export interface AllKeyRequest<Citizen extends AllKeyCitizen> {
  readonly citizen: Citizen;
  readonly actionName: GameActionName;
}

export interface AllKeyPress<Citizen extends AllKeyCitizen> {
  /** The citizens for whom the key works */
  readonly targets: readonly Citizen[];
  /**
   * True when all targets with a known position have the position of the
   * action. Null without such a target: a press changes no known position.
   */
  readonly isOn: boolean | null;
  readonly requests: readonly AllKeyRequest<Citizen>[];
}

/**
 * The press of the ALL key of an action: the targets and the requests. A
 * target is a listed citizen for whom a single key of the action works, and
 * gets the action of that key. A key that switches a known state sends one
 * position to all targets: off when all targets have it on, else on. For this
 * key, a citizen with an unknown position is not a target, because its toggle
 * is a guess. A target with the wanted position gets no request.
 */
export const planAllKeyPress = <Citizen extends AllKeyCitizen>(
  actionName: GameActionName,
  holdMilliseconds: number | null,
  citizens: readonly Citizen[],
): AllKeyPress<Citizen> => {
  const readings = citizens.flatMap((citizen) => {
    const { status, canRequestAction, playerStatus } = citizen;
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
            citizen,
            isInEffect: reading?.isInEffect ?? null,
            requestedActionName,
          },
        ];
  });
  const toRequest = ({
    citizen,
    requestedActionName,
  }: (typeof readings)[number]): AllKeyRequest<Citizen> => ({
    citizen,
    actionName: requestedActionName,
  });

  const control = readAction(actionName, null);
  if (holdMilliseconds !== null || control === null)
    return {
      targets: readings.map(({ citizen }) => citizen),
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
    targets: targets.map(({ citizen }) => citizen),
    isOn,
    requests: targets
      .filter(({ isInEffect }) => isSwitchedOff || isInEffect !== true)
      .map(toRequest),
  };
};
