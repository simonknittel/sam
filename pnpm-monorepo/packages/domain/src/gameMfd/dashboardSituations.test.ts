import { describe, expect, test } from "vitest";
import {
  GameCrewRole,
  GameEventType,
  GameLocomotion,
  GameOperatorMode,
  GameSessionState,
} from "../remoteControlProgram/gameTelemetryDefinitions.js";
import type {
  PlayerStatusValue,
  PlayerVitals,
} from "../remoteControlProgram/stateValues.js";
import {
  DashboardSituation,
  getDashboardSituation,
  INITIAL_DASHBOARD_SITUATION_TRACKER,
  updateDashboardSituation,
} from "./dashboardSituations.js";

const createPlayerStatus = (
  vitals: Partial<PlayerVitals>,
  lastEventType: GameEventType | null = null,
): PlayerStatusValue => ({
  vitals: {
    health: { current: 100, maximum: 100 },
    oxygen: { current: 1, maximum: 1 },
    hunger: { current: 100, maximum: 100 },
    thirst: { current: 100, maximum: 100 },
    body_temperature: 37,
    heart_rate: 70,
    gravity: 1,
    pressure: 1,
    intoxication_level: 0,
    locomotion: GameLocomotion.Seated,
    crew_role: GameCrewRole.Unspecified,
    seat_name: null,
    outside_temperature: 20,
    has_breathable_air: true,
    ambient_radiation_rate: 0,
    player_name: null,
    operator_mode: null,
    crime_stat: 0,
    ...vitals,
  },
  vehicle: null,
  weapons: null,
  tracked_contract: null,
  last_life_event:
    lastEventType === null
      ? null
      : { type: lastEventType, occurred_at: "2026-12-19T12:00:00.000Z" },
});

const getSituation = (
  playerStatus: PlayerStatusValue | null,
  sessionState: GameSessionState | null = GameSessionState.InGame,
  pageSituations: readonly DashboardSituation[] = Object.values(
    DashboardSituation,
  ),
) =>
  getDashboardSituation({
    playerStatus,
    gameSession:
      sessionState === null
        ? null
        : { state: sessionState, game_mode: null, debug: null },
    pageSituations: new Set(pageSituations),
  });

const PILOT = {
  crew_role: GameCrewRole.Pilot,
  operator_mode: GameOperatorMode.Flight,
};

describe("situation of the player", () => {
  test("the operator mode wins over the seat, and the seat over the locomotion", () => {
    for (const [vitals, situation] of [
      [PILOT, DashboardSituation.PilotSeat],
      [{ crew_role: GameCrewRole.Gunner }, DashboardSituation.GunnerSeat],
      [{ crew_role: GameCrewRole.Crew }, DashboardSituation.CrewSeat],
      [
        { ...PILOT, operator_mode: GameOperatorMode.Mining },
        DashboardSituation.Mining,
      ],
      [
        {
          crew_role: GameCrewRole.Gunner,
          operator_mode: GameOperatorMode.Salvage,
        },
        DashboardSituation.Salvage,
      ],
      [
        { ...PILOT, operator_mode: GameOperatorMode.Scanning },
        DashboardSituation.Scanning,
      ],
      [{ locomotion: GameLocomotion.OnFoot }, DashboardSituation.OnFoot],
      [{ locomotion: GameLocomotion.Eva }, DashboardSituation.Eva],
      // Seated with an unknown role
      [{}, null],
      [{ locomotion: 99, crew_role: 99, operator_mode: 99 }, null],
    ] as const)
      expect(getSituation(createPlayerStatus(vitals))).toBe(situation);
  });

  test("a situation without a page falls back to the seat", () => {
    const scanningPilot = createPlayerStatus({
      ...PILOT,
      operator_mode: GameOperatorMode.Scanning,
    });
    const getSituationFor = (pageSituations: readonly DashboardSituation[]) =>
      getSituation(scanningPilot, GameSessionState.InGame, pageSituations);

    expect(
      getSituationFor([
        DashboardSituation.PilotSeat,
        DashboardSituation.OnFoot,
      ]),
    ).toBe(DashboardSituation.PilotSeat);
    expect(getSituationFor([DashboardSituation.OnFoot])).toBeNull();
  });

  test("the menu, a loading screen, the death and missing values tell no situation", () => {
    const pilot = createPlayerStatus(PILOT);

    expect(getSituation(pilot, null)).toBe(DashboardSituation.PilotSeat);
    expect(getSituation(pilot, GameSessionState.FrontEnd)).toBeNull();
    expect(getSituation(pilot, GameSessionState.Loading)).toBeNull();
    expect(getSituation(null)).toBeNull();
    expect(getSituation({ ...pilot, vitals: null })).toBeNull();
    expect(
      getSituation(createPlayerStatus(PILOT, GameEventType.ActorDead)),
    ).toBeNull();
    expect(
      getSituation(createPlayerStatus(PILOT, GameEventType.ActorRespawn)),
    ).toBe(DashboardSituation.PilotSeat);
  });
});

test("a situation counts after one second without a change, and stays without a new one", () => {
  const { PilotSeat, OnFoot, Eva } = DashboardSituation;
  /** Each observation with its time in milliseconds */
  const observe = (
    observations: readonly (readonly [number, DashboardSituation | null])[],
  ) =>
    observations.reduce(
      (tracker, [now, observed]) =>
        updateDashboardSituation(tracker, observed, now),
      INITIAL_DASHBOARD_SITUATION_TRACKER,
    ).situation;
  const start = [
    [0, PilotSeat],
    [1_000, PilotSeat],
  ] as const;

  expect(observe([[0, PilotSeat]])).toBeNull();
  expect(
    observe([
      [0, PilotSeat],
      [250, PilotSeat],
      [999, PilotSeat],
    ]),
  ).toBeNull();
  expect(observe(start)).toBe(PilotSeat);
  expect(observe([...start, [2_000, null], [9_000, null]])).toBe(PilotSeat);
  expect(observe([...start, [2_000, OnFoot], [3_000, OnFoot]])).toBe(OnFoot);
  // Each interruption starts the second again
  for (const interruption of [PilotSeat, Eva, null])
    expect(
      observe([
        ...start,
        [2_000, OnFoot],
        [2_500, interruption],
        [2_750, OnFoot],
        [3_500, OnFoot],
      ]),
    ).toBe(PilotSeat);
});
