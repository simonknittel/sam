import { describe, expect, test } from "vitest";
import { computeRelativeChange, computeWalletSums } from "./walletSums.js";

const toRows = (balances: readonly bigint[]) =>
  balances.map((balance) => ({ balance }));

describe("computeWalletSums", () => {
  test("counts each increase as revenue and each decrease as expenses, also a wipe", () => {
    expect(
      computeWalletSums(toRows([100n, 150n, 120n, 200n, 0n, 50n])),
    ).toEqual({
      revenue: 50n + 80n + 50n,
      expenses: 30n + 200n,
      profit: -50n,
      lastBalance: 50n,
    });
  });

  test("uses the first row as the baseline", () => {
    expect(computeWalletSums(toRows([5_000n]))).toEqual({
      revenue: 0n,
      expenses: 0n,
      profit: 0n,
      lastBalance: 5_000n,
    });
    expect(computeWalletSums([])).toBeNull();
  });

  test("stays exact above the safe integers of a number", () => {
    const large = 2n ** 60n;

    expect(computeWalletSums(toRows([large, large + 1n]))).toMatchObject({
      revenue: 1n,
      lastBalance: large + 1n,
    });
  });
});

describe("computeRelativeChange", () => {
  test.each([
    ["an increase", 150n, 100n, 0.5],
    ["a decrease", 25n, 100n, -0.75],
    ["an increase from a negative value", 50n, -100n, 1.5],
    ["no change", 100n, 100n, 0],
  ])("%s", (_description, current, previous, expectedChange) => {
    expect(computeRelativeChange(current, previous)).toBe(expectedChange);
  });

  test("gives no change without a previous value or for a previous value of 0", () => {
    expect(computeRelativeChange(100n, null)).toBeNull();
    expect(computeRelativeChange(100n, 0n)).toBeNull();
  });
});
