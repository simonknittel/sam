import {
  GameCrewRole,
  GameEventType,
  GameLocomotion,
  GameOperatorMode,
  GameSessionState,
} from "../remoteControlProgram/gameTelemetryDefinitions.js";
import type {
  GameSessionValue,
  PlayerStatusValue,
  PlayerVitals,
} from "../remoteControlProgram/stateValues.js";

/**
 * What the player does in the game. A page of a dashboard can open
 * automatically for a situation. The values are immutable data: the stored
 * dashboards contain them.
 */
export enum DashboardSituation {
  PilotSeat = "pilot_seat",
  GunnerSeat = "gunner_seat",
  CrewSeat = "crew_seat",
  OnFoot = "on_foot",
  Eva = "eva",
  Mining = "mining",
  Salvage = "salvage",
  Scanning = "scanning",
}

const getSituationOfOperatorMode = (
  operatorMode: PlayerVitals["operator_mode"],
): DashboardSituation | null => {
  switch (operatorMode) {
    case GameOperatorMode.Mining:
      return DashboardSituation.Mining;
    case GameOperatorMode.Salvage:
      return DashboardSituation.Salvage;
    case GameOperatorMode.Scanning:
      return DashboardSituation.Scanning;
    // The other modes belong to the seat
    default:
      return null;
  }
};

const getSituationOfSeat = (
  crewRole: PlayerVitals["crew_role"],
): DashboardSituation | null => {
  switch (crewRole) {
    case GameCrewRole.Pilot:
      return DashboardSituation.PilotSeat;
    case GameCrewRole.Gunner:
      return DashboardSituation.GunnerSeat;
    case GameCrewRole.Crew:
      return DashboardSituation.CrewSeat;
    // Without a seat, or an unknown value of the game
    default:
      return null;
  }
};

const getSituationOfLocomotion = (
  locomotion: PlayerVitals["locomotion"],
): DashboardSituation | null => {
  switch (locomotion) {
    case GameLocomotion.OnFoot:
      return DashboardSituation.OnFoot;
    case GameLocomotion.Eva:
      return DashboardSituation.Eva;
    // A seat with an unknown role, or an unknown value of the game
    default:
      return null;
  }
};

/** The values of the states. Null without a current value. */
export interface DashboardSituationInput {
  readonly playerStatus: PlayerStatusValue | null;
  readonly gameSession: GameSessionValue | null;
  /** The situations of the pages of the dashboard */
  readonly pageSituations: ReadonlySet<DashboardSituation>;
}

/**
 * The situation of the player that has a page: the operator mode wins over the
 * seat, and the seat wins over the locomotion. For example, a pilot who scans
 * is in the pilot seat when no page is for the scanning. Null when the values
 * tell no situation: in the main menu, in a loading screen, after the death of
 * the player, or with unknown values. A downed player keeps a situation,
 * because the game sends no event of a revive.
 */
export const getDashboardSituation = ({
  playerStatus,
  gameSession,
  pageSituations,
}: DashboardSituationInput): DashboardSituation | null => {
  if (
    gameSession?.state === GameSessionState.FrontEnd ||
    gameSession?.state === GameSessionState.Loading
  )
    return null;

  if (
    !playerStatus?.vitals ||
    playerStatus.last_life_event?.type === GameEventType.ActorDead
  )
    return null;

  const { operator_mode, crew_role, locomotion } = playerStatus.vitals;

  return (
    [
      getSituationOfOperatorMode(operator_mode),
      getSituationOfSeat(crew_role),
      getSituationOfLocomotion(locomotion),
    ].find(
      (situation) => situation !== null && pageSituations.has(situation),
    ) ?? null
  );
};

/** The situation over the time (see `updateDashboardSituation()`) */
export interface DashboardSituationTracker {
  /** Null before the first situation */
  readonly situation: DashboardSituation | null;
  /** A new situation that only the last update showed */
  readonly candidate: DashboardSituation | null;
}

export const INITIAL_DASHBOARD_SITUATION_TRACKER: DashboardSituationTracker = {
  situation: null,
  candidate: null,
};

/**
 * The tracker after one update of the states. A new situation counts when two
 * updates in sequence show it, thus a short change of the values does not
 * switch the page. Without a situation (null), the last one stays.
 *
 * Call it once for each new value, and not for a stale value.
 */
export const updateDashboardSituation = (
  tracker: DashboardSituationTracker,
  observed: DashboardSituation | null,
): DashboardSituationTracker => {
  if (observed === null || observed === tracker.situation)
    return { situation: tracker.situation, candidate: null };

  return observed === tracker.candidate
    ? { situation: observed, candidate: null }
    : { situation: tracker.situation, candidate: observed };
};
