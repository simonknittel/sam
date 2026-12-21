import { DashboardGroupLayout } from "@sam-monorepo/domain";
import { expect, test } from "vitest";
import { arrangeGroupGrid } from "./groupLayout";

const SQUARE = { width: 1, height: 1 };

test("the grid gives the slots the most space of the design size", () => {
  const arrange = (slotCount: number) =>
    arrangeGroupGrid(DashboardGroupLayout.Tiles, slotCount, SQUARE);

  expect(arrange(1)).toEqual({ columns: 1, rows: 1 });
  expect(arrange(3)).toEqual({ columns: 3, rows: 1 });
  expect(arrange(10)).toEqual({ columns: 5, rows: 2 });
  expect(arrange(21)).toEqual({ columns: 7, rows: 3 });
});
