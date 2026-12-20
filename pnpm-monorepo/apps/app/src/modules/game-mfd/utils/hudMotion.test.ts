import { expect, test } from "vitest";
import { getPositionOfMovement } from "./hudMotion";

const FULL_TURN = 360;

test("a movement ends at its target", () => {
  expect(getPositionOfMovement(100, 200, 0.5)).toBe(150);
  expect(getPositionOfMovement(100, 200, 1)).toBe(200);
});

test.each([
  { start: 350, target: 10, middle: 360 },
  { start: 10, target: 350, middle: 0 },
  { start: 90, target: 180, middle: 135 },
  // A new target during the movement from 350 to 10
  { start: 365, target: 355, middle: 360 },
])(
  "the heading moves from $start to $target the short way",
  ({ start, target, middle }) => {
    expect(getPositionOfMovement(start, target, 0.5, FULL_TURN)).toBe(middle);
    expect(getPositionOfMovement(start, target, 1, FULL_TURN)).toBe(target);
  },
);
