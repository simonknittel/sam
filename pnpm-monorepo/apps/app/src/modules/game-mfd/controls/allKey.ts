import type { GameActionName } from "@sam-monorepo/domain";
import { GameConnectionStatus } from "../runtime/gameConnectionStatus";
import type { PlayerStatusState } from "../runtime/usePlayerStatusState";
import { ControlPosition, readAction } from "./gameControls";
import { isActionInactive } from "./vehicleActions";

/** One listed citizen of a group widget, as the ALL key sees it */
export interface AllKeyCitizen {
  readonly citizenId: string;
  readonly status: GameConnectionStatus;
  /** A grant for actions of the citizen names the action */
  readonly canRequestAction: boolean;
  readonly playerStatus: PlayerStatusState | null;
}

export interface AllKeyRequest {
  readonly citizenId: string;
  readonly actionName: GameActionName;
  /** The action changes the position of a control */
  readonly isChangeExpected: boolean;
}

export interface AllKeyPress {
  /** The citizens for whom a single key of the action works */
  readonly targetIds: readonly string[];
  /** True when all targets have the position of the action. Null without a position. */
  readonly isOn: boolean | null;
  readonly requests: readonly AllKeyRequest[];
}

/**
 * The press of the ALL key of an action: the targets and the requests. A
 * target is a listed citizen for whom a single key of the action works. A key
 * that switches a known state sends one position to all targets: on when at
 * least one target has it off, else off. A target with an unknown position or
 * with the wanted position gets no request.
 */
export const planAllKeyPress = (
  actionName: GameActionName,
  holdMilliseconds: number | null,
  citizens: readonly AllKeyCitizen[],
): AllKeyPress => {
  const targets = citizens.filter(
    ({ status, canRequestAction, playerStatus }) =>
      canRequestAction &&
      status === GameConnectionStatus.Live &&
      !isActionInactive(actionName, playerStatus),
  );
  const targetIds = targets.map(({ citizenId }) => citizenId);
  const sendToAll = () => ({
    targetIds,
    isOn: null,
    requests: targetIds.map((citizenId) => ({
      citizenId,
      actionName,
      isChangeExpected: false,
    })),
  });

  // The hold time belongs to the action that the user selected
  if (holdMilliseconds !== null || readAction(actionName, null) === null)
    return sendToAll();

  const readings = targets.flatMap(({ citizenId, playerStatus }) => {
    const reading = readAction(actionName, playerStatus);
    return reading ? [{ citizenId, reading }] : [];
  });
  const isOn =
    readings.length > 0 &&
    readings.every(({ reading }) => reading.isInEffect === true);

  if (readings.some(({ reading }) => reading.isToggle)) {
    const wantedPosition = readings.some(
      ({ reading }) => reading.position === ControlPosition.Off,
    )
      ? ControlPosition.On
      : ControlPosition.Off;

    return {
      targetIds,
      isOn,
      requests: readings
        .filter(
          ({ reading: { position } }) =>
            (position === ControlPosition.On ||
              position === ControlPosition.Off) &&
            position !== wantedPosition,
        )
        .map(({ citizenId, reading }) => ({
          citizenId,
          actionName: reading.requestedActionName,
          isChangeExpected: true,
        })),
    };
  }

  // The action sets one position: a target that has it needs no request
  return {
    targetIds,
    isOn,
    requests: readings
      .filter(({ reading }) => reading.isInEffect !== true)
      .map(({ citizenId }) => ({
        citizenId,
        actionName,
        isChangeExpected: true,
      })),
  };
};
