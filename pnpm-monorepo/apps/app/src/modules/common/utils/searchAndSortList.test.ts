import { describe, expect, test } from "vitest";
import { compareBy, searchAndSortList, SortOrder } from "./searchAndSortList";

interface Row {
  readonly name: string;
  readonly reporter: string | null;
  readonly count: number | null;
}

const ROWS: readonly Row[] = [
  { name: "Bravo", reporter: "Kira", count: 2 },
  { name: "alpha", reporter: null, count: null },
  { name: "Charlie", reporter: "Alpha_Rook", count: 2 },
  { name: "Delta", reporter: "Jax", count: 5 },
];

const getNames = (rows: readonly Row[]) => rows.map((row) => row.name);

const byName = compareBy<Row>((row) => row.name, SortOrder.Ascending);

describe("search and sort list", () => {
  test("finds the search text in each text of an item, without case and spaces", () => {
    const rows = searchAndSortList(ROWS, {
      search: {
        query: "  ALPHA ",
        getTexts: (row) => [row.name, row.reporter],
      },
    });

    expect(getNames(rows)).toEqual(["alpha", "Charlie"]);
  });

  test("keeps the missing values last in both orders and breaks ties", () => {
    const sortByCount = (order: SortOrder) =>
      getNames(
        searchAndSortList(ROWS, {
          compare: compareBy((row) => row.count, order, byName),
        }),
      );

    expect(sortByCount(SortOrder.Descending)).toEqual([
      "Delta",
      "Bravo",
      "Charlie",
      "alpha",
    ]);
    expect(sortByCount(SortOrder.Ascending)).toEqual([
      "Bravo",
      "Charlie",
      "Delta",
      "alpha",
    ]);
  });

  test("applies the other filters together with the search", () => {
    const rows = searchAndSortList(ROWS, {
      search: { query: "a", getTexts: (row) => [row.name] },
      filter: (row) => row.count !== null && row.count > 2,
    });

    expect(getNames(rows)).toEqual(["Delta"]);
  });
});
