import { expect, test } from "vitest";
import {
  CapabilityId,
  GAME_SESSION_CAPABILITY,
  LOCATION_CAPABILITY,
  PLAYER_STATUS_CAPABILITY,
} from "./catalog.js";
import {
  StateFieldRecorder,
  type StateFieldChange,
} from "./stateFieldRecorder.js";
import type {
  GameSessionValue,
  PlayerStatusValue,
  StateValue,
} from "./stateValues.js";

const START = Date.parse("2026-12-19T10:00:00.000Z");
const at = (milliseconds: number) => new Date(START + milliseconds);

const PLAYER_STATUS: PlayerStatusValue = {
  vitals: null,
  vehicle: null,
  weapons: null,
  tracked_contract: null,
  last_life_event: null,
};

const createPlayerStatus = (value: Partial<PlayerStatusValue>): StateValue => ({
  capability_id: CapabilityId.PlayerStatus,
  capability_version: PLAYER_STATUS_CAPABILITY.version,
  value: { ...PLAYER_STATUS, ...value },
});

const createGameSession = (
  framesPerSecond: number,
  universeTime: number,
): StateValue => ({
  capability_id: CapabilityId.GameSession,
  capability_version: GAME_SESSION_CAPABILITY.version,
  value: {
    state: 2,
    game_mode: "SC_Default",
    debug: {
      frames_per_second: framesPerSecond,
      frame_time_milliseconds: null,
      video_memory_used: null,
      video_memory_budget: null,
      ping_milliseconds: null,
      server_frames_per_second: null,
      universe_time: universeTime,
      shard: "shard",
    },
  } satisfies GameSessionValue,
});

const createLocation = (isArmisticeZone: boolean): StateValue => ({
  capability_id: CapabilityId.Location,
  capability_version: LOCATION_CAPABILITY.version,
  value: {
    locations: [],
    jurisdiction: null,
    is_armistice_zone: isArmisticeZone,
  },
});

const toRows = (changes: readonly StateFieldChange[]) =>
  changes.map(({ fieldPath, value }) => [fieldPath, value]);

test("the first observation gives the start values, then each change of a flag gives a row", () => {
  const recorder = new StateFieldRecorder();

  expect(recorder.observe([createLocation(false)], at(0))).toEqual([
    {
      capabilityId: CapabilityId.Location,
      fieldPath: "is_armistice_zone",
      observedAt: at(0),
      value: false,
      isPeriodStart: true,
    },
  ]);
  // A value of one frame
  expect(
    [true, false, false].flatMap((value, index) =>
      recorder.observe([createLocation(value)], at(50 * (index + 1))),
    ),
  ).toMatchObject([
    { value: true, observedAt: at(50), isPeriodStart: false },
    { value: false, observedAt: at(100), isPeriodStart: false },
  ]);
});

test("a measurement waits for its minimum time, and its last value is not lost", () => {
  const recorder = new StateFieldRecorder();
  recorder.observe([createGameSession(60, 1)], at(0));

  expect(recorder.observe([createGameSession(50, 2)], at(9_000))).toEqual([]);
  // The same values again: the row that waited, and no row for the clock
  expect(
    toRows(recorder.observe([createGameSession(50, 3)], at(10_000))),
  ).toEqual([["debug.frames_per_second", 50]]);
  expect(recorder.observe([createGameSession(50, 4)], at(30_000))).toEqual([]);
});

test("a state without a value ends the values of its fields at once", () => {
  const recorder = new StateFieldRecorder();
  recorder.observe([createGameSession(60, 1), createLocation(true)], at(0));

  expect(toRows(recorder.observe([createGameSession(60, 1)], at(50)))).toEqual([
    ["is_armistice_zone", null],
  ]);
  expect(recorder.observe([createGameSession(60, 1)], at(100))).toEqual([]);
  expect(
    recorder.observe([createGameSession(60, 1), createLocation(true)], at(150)),
  ).toMatchObject([{ value: true, isPeriodStart: false }]);
});

test("a second event with the same type gives a row", () => {
  const recorder = new StateFieldRecorder();
  const observeLifeEvent = (occurredAt: string, milliseconds: number) =>
    toRows(
      recorder.observe(
        [
          createPlayerStatus({
            last_life_event: { type: 3, occurred_at: occurredAt },
          }),
        ],
        at(milliseconds),
      ),
    );
  recorder.observe([createPlayerStatus({})], at(0));

  expect(observeLifeEvent("2026-12-19T10:00:01.000Z", 1_000)).toEqual([
    ["last_life_event.type", 3],
    ["last_life_event.occurred_at", "2026-12-19T10:00:01.000Z"],
  ]);
  expect(observeLifeEvent("2026-12-19T10:00:01.000Z", 2_000)).toEqual([]);
  expect(observeLifeEvent("2026-12-19T10:00:03.000Z", 3_000)).toEqual([
    ["last_life_event.type", 3],
    ["last_life_event.occurred_at", "2026-12-19T10:00:03.000Z"],
  ]);
});

test("a copy does not change its original", () => {
  const recorder = new StateFieldRecorder();
  recorder.observe([createLocation(false)], at(0));
  recorder.copy().observe([createLocation(true)], at(50));

  expect(toRows(recorder.observe([createLocation(true)], at(100)))).toEqual([
    ["is_armistice_zone", true],
  ]);
});
