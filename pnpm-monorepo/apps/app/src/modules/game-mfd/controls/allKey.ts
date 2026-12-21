import type { GameActionName } from "@sam-monorepo/domain";
import { GameConnectionStatus } from "../runtime/gameConnectionStatus";
import type { PlayerStatusState } from "../runtime/usePlayerStatusState";
import { ControlPosition, readAction } from "./gameControls";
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
  /** The citizens for whom a single key of the action works */
  readonly targetIds: readonly string[];
  /** True when all targets have the position of the action. Null without a position. */
  readonly isOn: boolean | null;
  /** True when the requests change the position of a control */
  readonly isChangeExpected: boolean;
  readonly requests: readonly AllKeyRequest[];
}

/**
 * The press of the ALL key of an action: the targets and the requests. A
 * target is a listed citizen for whom a single key of the action works, and
 * gets the action of that key. A key that switches a known state sends one
 * position to all targets: on when at least one target has it off, else off.
 * A target with an unknown position or with the wanted position gets no
 * request.
 */
export const planAllKeyPress = (
  actionName: GameActionName,
  holdMilliseconds: number | null,
  citizens: readonly AllKeyCitizen[],
): AllKeyPress => {
  const targets = citizens.flatMap(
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
        : [{ citizenId, reading, requestedActionName }];
    },
  );
  const targetIds = targets.map(({ citizenId }) => citizenId);
  const toRequest = ({
    citizenId,
    requestedActionName,
  }: (typeof targets)[number]): AllKeyRequest => ({
    citizenId,
    actionName: requestedActionName,
  });

  if (holdMilliseconds !== null || readAction(actionName, null) === null)
    return {
      targetIds,
      isOn: null,
      isChangeExpected: false,
      requests: targets.map(toRequest),
    };

  const isOn =
    targets.length > 0 &&
    targets.every(({ reading }) => reading?.isInEffect === true);

  if (targets.some(({ reading }) => reading?.isToggle)) {
    const wantedPosition = targets.some(
      ({ reading }) => reading?.position === ControlPosition.Off,
    )
      ? ControlPosition.On
      : ControlPosition.Off;

    return {
      targetIds,
      isOn,
      isChangeExpected: true,
      requests: targets
        .filter(({ reading }) => {
          const position = reading?.position;
          return (
            (position === ControlPosition.On ||
              position === ControlPosition.Off) &&
            position !== wantedPosition
          );
        })
        .map(toRequest),
    };
  }

  // The action sets one position: a target that has it needs no request
  return {
    targetIds,
    isOn,
    isChangeExpected: true,
    requests: targets
      .filter(({ reading }) => reading?.isInEffect !== true)
      .map(toRequest),
  };
};
