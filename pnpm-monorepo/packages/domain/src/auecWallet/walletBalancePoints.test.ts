import { expect, test } from "vitest";
import {
  reduceWalletBalancePoints,
  type WalletBalancePoint,
} from "./walletBalancePoints.js";

const START_TIME = Date.parse("2026-12-01T00:00:00.000Z");
const MINUTE_MILLISECONDS = 60 * 1000;

const toPoints = (balances: readonly number[]): WalletBalancePoint[] =>
  balances.map((balance, index) => ({
    time: new Date(START_TIME + index * MINUTE_MILLISECONDS),
    balance,
  }));

test("keeps the points up to the limit", () => {
  const points = toPoints([1, 5, 2, 8]);

  expect(reduceWalletBalancePoints(points, 4)).toEqual(points);
});

test("keeps the first, the last, the minimum and the maximum of each bucket, in the order of the time", () => {
  // Two buckets of five points each
  const points = toPoints([50, 10, 30, 90, 40, 60, 70, 5, 80, 20]);

  expect(
    reduceWalletBalancePoints(points, 8).map(({ balance }) => balance),
  ).toEqual([50, 10, 90, 40, 60, 5, 80, 20]);
});

test("keeps the first and the last point of a long series", () => {
  const points = toPoints(
    Array.from({ length: 10_000 }, (_, index) => (index * 7919) % 1_000),
  );

  const reducedPoints = reduceWalletBalancePoints(points);

  expect(reducedPoints.length).toBeLessThanOrEqual(2_000);
  expect(reducedPoints.at(0)).toBe(points.at(0));
  expect(reducedPoints.at(-1)).toBe(points.at(-1));
  expect(Math.min(...reducedPoints.map(({ balance }) => balance))).toBe(0);
  expect(Math.max(...reducedPoints.map(({ balance }) => balance))).toBe(999);
});
