import { describe, expect, test } from "vitest";
import {
  choiceFilter,
  dateRangeFilter,
  defineListFilters,
  multiChoiceFilter,
  sortFilter,
  textFilter,
} from "./listFilters";

const filters = defineListFilters(
  {
    status: choiceFilter({
      label: "Status",
      choices: [
        { value: "open", label: "Offen" },
        { value: "closed", label: "Geschlossen" },
      ],
      defaultValue: "open",
    }),
    owner: choiceFilter({ label: "Besitzer", defaultValue: "" }),
    usage: multiChoiceFilter({
      label: "Verwendung",
      choices: [
        { value: "wiki", label: "Wiki" },
        { value: "event", label: "Event" },
      ],
    }),
    q: textFilter({ label: "Name" }),
    period: dateRangeFilter({
      label: "Zeitraum",
      fromName: "from",
      toName: "to",
    }),
    sort: sortFilter({
      choices: [
        { value: "name-asc", label: "Name A - Z" },
        { value: "name-desc", label: "Name Z - A" },
      ],
      defaultValue: "name-desc",
    }),
  },
  { cursorPagination: true },
);

describe("list filters", () => {
  test("give the defaults for an empty URL", async () => {
    expect(await filters.load(Promise.resolve({}))).toEqual({
      status: "open",
      owner: "",
      usage: [],
      q: null,
      period: { from: null, to: null },
      sort: "name-desc",
      cursor: null,
      direction: "next",
    });
  });

  test("give the default for a value that is not a choice, for example of an old link", async () => {
    const values = await filters.load({
      status: "deleted",
      usage: ["wiki", "removed"],
      sort: "count-desc",
    });

    expect(values.status).toBe("open");
    expect(values.usage).toEqual(["wiki"]);
    expect(values.sort).toBe("name-desc");
  });

  test("load each value of the URL", async () => {
    expect(
      await filters.load({
        status: "closed",
        owner: "citizen-1",
        usage: "wiki,event",
        q: "Cutlass",
        from: "2026-12-01",
        to: "2026-12-13",
        sort: "name-asc",
        cursor: "abc",
        direction: "prev",
      }),
    ).toEqual({
      status: "closed",
      owner: "citizen-1",
      usage: ["wiki", "event"],
      q: "Cutlass",
      period: { from: "2026-12-01", to: "2026-12-13" },
      sort: "name-asc",
      cursor: "abc",
      direction: "prev",
    });
  });

  test("tell the sidebar the URL parameter and the reset of the pagination", () => {
    expect(filters.fields.status).toMatchObject({
      name: "status",
      label: "Status",
      defaultValue: "open",
      resetsPagination: true,
    });
    expect(
      defineListFilters({ q: textFilter({ label: "Name" }) }).fields.q
        .resetsPagination,
    ).toBe(false);
  });

  test("name the filters to reset only when a filter hides entries", async () => {
    const names = [
      "status",
      "owner",
      "usage",
      "q",
      "from",
      "to",
      "cursor",
      "direction",
    ];

    expect(
      filters.getActiveFilters(
        await filters.load({ sort: "name-asc", q: " ", cursor: "abc" }),
      ),
    ).toBeNull();
    expect(
      filters.getActiveFilters(await filters.load({ status: "closed" })),
    ).toEqual({ names });
    expect(
      filters.getActiveFilters(await filters.load({ usage: "wiki" })),
    ).toEqual({ names });
    expect(
      filters.getActiveFilters(await filters.load({ to: "2026-12-13" })),
    ).toEqual({ names });
  });
});
