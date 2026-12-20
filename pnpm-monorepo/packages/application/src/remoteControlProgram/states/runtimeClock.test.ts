import { expect, test } from "vitest";
import { FrameLane, RuntimeClock } from "./runtimeClock.js";

const START = Date.parse("2026-12-20T12:00:00.000Z");
const BLOCK_MILLISECONDS = 20_000;

test("uses the lowest difference of the last messages, but not the one from before a pause", () => {
  const clock = new RuntimeClock();
  /** The difference after a block that the machine sends at its time plus `clockOffset` */
  const observe = (
    milliseconds: number,
    deliveryMilliseconds: number,
    clockOffset = 0,
  ) =>
    clock.observe(
      FrameLane.History,
      START + milliseconds + clockOffset,
      new Date(START + milliseconds + deliveryMilliseconds),
    ).differenceMilliseconds;

  expect(observe(0, 300)).toBe(300);
  expect(observe(BLOCK_MILLISECONDS, 40)).toBe(40);
  // The next period also uses the period before it
  expect(observe(2 * BLOCK_MILLISECONDS, 900)).toBe(40);
  expect(observe(3 * BLOCK_MILLISECONDS, 500)).toBe(40);

  // 5 minutes without a connection, and the owner set the clock back by 1 minute
  expect(observe(18 * BLOCK_MILLISECONDS, 50, -60_000)).toBe(60_050);
});
