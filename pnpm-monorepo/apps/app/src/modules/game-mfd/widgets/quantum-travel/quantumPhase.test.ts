import { GameMasterMode, GameQuantumTravelState } from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import { getQuantumPhase, getTripProgress } from "./quantumPhase";

const IDLE = {
  state: GameQuantumTravelState.Idle,
  spool: 0,
  calibration: 0,
  destination: null,
  time_to_arrival_seconds: null,
  distance_meters: null,
};

const NAVIGATION = { mode: GameMasterMode.Navigation, is_spooled: true };

describe("getQuantumPhase()", () => {
  test.each([
    [{ state: GameQuantumTravelState.Off }, "OFF"],
    [{ spool: 0.4 }, "SPOOLING"],
    [{ spool: 1 }, "SPOOLED"],
    [{ spool: 1, calibration: 0.5 }, "CALIBRATING"],
    [{ spool: 1, calibration: 1 }, "READY"],
    [{ state: GameQuantumTravelState.Aligning }, "ALIGNING"],
    [{ state: GameQuantumTravelState.Cooldown }, "COOLDOWN"],
    [{ state: GameQuantumTravelState.Unspecified }, null],
  ])("%o", (travel, phase) => {
    expect(getQuantumPhase({ ...IDLE, ...travel }, NAVIGATION, null)).toBe(
      phase,
    );
  });

  test.each([
    [100, "IN FLIGHT"],
    [25, "APPROACHING"],
    [10, "ARRIVING"],
    [null, "IN FLIGHT"],
  ])("%s seconds before the arrival", (time_to_arrival_seconds, phase) => {
    const travel = {
      ...IDLE,
      state: GameQuantumTravelState.Traveling,
      time_to_arrival_seconds,
    };

    expect(
      getQuantumPhase(travel, NAVIGATION, { seconds: 100, meters: null }),
    ).toBe(phase);
  });
});

test("the progress needs the distance at the start", () => {
  const travel = { ...IDLE, distance_meters: 250 };

  expect(getTripProgress(travel, { seconds: null, meters: 1_000 })).toBe(75);
  expect(getTripProgress(travel, null)).toBeNull();
});
