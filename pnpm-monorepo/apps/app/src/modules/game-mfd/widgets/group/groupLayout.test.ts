import { DashboardGroupLayout } from "@sam-monorepo/domain";
import { expect, test } from "vitest";
import { arrangeGroupGrid, getGroupDesignSize } from "./groupLayout";

const SQUARE = { width: 1, height: 1 };

test("the grid gives the slots the most space of the widget", () => {
  const arrange = (
    slotCount: number,
    widgetSize = getGroupDesignSize(DashboardGroupLayout.Tiles),
  ) =>
    arrangeGroupGrid(DashboardGroupLayout.Tiles, slotCount, SQUARE, widgetSize);

  expect(arrange(1)).toEqual({ columns: 1, rows: 1 });
  expect(arrange(3)).toEqual({ columns: 3, rows: 1 });
  expect(arrange(10)).toEqual({ columns: 5, rows: 2 });
  expect(arrange(21)).toEqual({ columns: 7, rows: 3 });

  expect(arrange(3, { width: 3, height: 6 })).toEqual({ columns: 1, rows: 3 });
  expect(arrange(10, { width: 6, height: 6 })).toEqual({
    columns: 4,
    rows: 3,
  });
});

test("of two grids with nearly the same slot size, the less distorted one wins", () => {
  expect(
    arrangeGroupGrid(
      DashboardGroupLayout.Cards,
      7,
      { width: 2, height: 2 },
      { width: 12, height: 4 },
    ),
  ).toEqual({ columns: 4, rows: 2 });
});
