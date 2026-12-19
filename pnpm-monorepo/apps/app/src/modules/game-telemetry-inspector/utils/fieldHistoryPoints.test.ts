import { expect, test } from "vitest";
import { toFieldHistoryPoints } from "./fieldHistoryPoints";

test("a value stays until the next step, until a gap and until the end of the range", () => {
  expect(
    toFieldHistoryPoints(
      [
        { time: new Date(0), value: 100 },
        { time: new Date(10), value: 80 },
        { time: new Date(20), value: null },
        { time: new Date(50), value: 90 },
      ],
      new Date(60),
    ),
  ).toEqual([
    { time: 0, value: 100 },
    { time: 10, value: 80 },
    { time: 20, value: 80 },
    { time: 20, value: null },
    { time: 50, value: 90 },
    { time: 60, value: 90 },
  ]);
});
