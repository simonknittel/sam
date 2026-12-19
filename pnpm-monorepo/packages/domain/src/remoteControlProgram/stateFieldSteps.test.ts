import { expect, test } from "vitest";
import {
  createStateFieldSteps,
  type StateFieldHistoryRow,
} from "./stateFieldSteps.js";

const at = (seconds: number) =>
  new Date(Date.parse("2026-12-19T10:00:00.000Z") + seconds * 1_000);

const createSteps = (
  periods: readonly (readonly [start: number, end: number])[],
  rows: readonly (readonly [
    time: number,
    value: StateFieldHistoryRow["value"],
    isPeriodStart?: boolean,
  ])[],
  now: number,
) =>
  createStateFieldSteps(
    periods.map(([start, end]) => ({ startedAt: at(start), endedAt: at(end) })),
    rows.map(([time, value, isPeriodStart = false]) => ({
      observedAt: at(time),
      value,
      isPeriodStart,
    })),
    at(now),
  ).map(({ time, value }) => [
    (time.getTime() - at(0).getTime()) / 1_000,
    value,
  ]);

test("gives a step without a value between two sessions, and after the last session", () => {
  expect(
    createSteps(
      [
        [0, 100],
        [500, 600],
      ],
      [
        [0, "Levski", true],
        [50, "Hangar"],
        [500, "Hangar", true],
      ],
      1_000,
    ),
  ).toEqual([
    [0, "Levski"],
    [50, "Hangar"],
    [100, null],
    [500, "Hangar"],
    [600, null],
  ]);
});

test("a short pause with the same value gives no step, and a current value has no end", () => {
  expect(
    createSteps(
      [
        [0, 100],
        [110, 200],
      ],
      [
        [0, 5, true],
        [110, 5, true],
        [150, 6],
      ],
      210,
    ),
  ).toEqual([
    [0, 5],
    [150, 6],
  ]);
});

test("a period without a first value ends the value before it", () => {
  expect(
    createSteps(
      [
        [0, 100],
        [110, 200],
      ],
      [
        [0, true, true],
        [150, false],
      ],
      210,
    ),
  ).toEqual([
    [0, true],
    [110, null],
    [150, false],
  ]);
});

test("keeps a second event with the same type, and gives nothing without a value", () => {
  expect(
    createSteps(
      [[0, 100]],
      [
        [20, 3],
        [40, 3],
      ],
      100,
    ),
  ).toEqual([
    [20, 3],
    [40, 3],
  ]);
  expect(createSteps([[0, 100]], [], 1_000)).toEqual([]);
});
