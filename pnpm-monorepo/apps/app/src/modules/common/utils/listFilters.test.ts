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
    tags: multiChoiceFilter({ label: "Tags", maxValues: 2 }),
    q: textFilter({ label: "Name" }),
    period: dateRangeFilter({ label: "Zeitraum" }),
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
      tags: [],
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

  test("give the default for a value that is not one of the choices from the database", async () => {
    const values = await filters.load(
      { owner: "citizen-2", tags: "tag-1,removed,tag-2,tag-3" },
      {
        owner: [{ value: "citizen-1", label: "Citizen 1" }],
        tags: ["tag-1", "tag-2", "tag-3"].map((tag) => ({
          value: tag,
          label: tag,
        })),
      },
    );

    expect(values.owner).toBe("");
    expect(values.tags).toEqual(["tag-1", "tag-2"]);
  });

  test("load each value of the URL", async () => {
    expect(
      await filters.load({
        status: "closed",
        owner: "citizen-1",
        usage: "wiki,event",
        tags: "tag-1",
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
      tags: ["tag-1"],
      q: "Cutlass",
      period: { from: "2026-12-01", to: "2026-12-13" },
      sort: "name-asc",
      cursor: "abc",
      direction: "prev",
    });
  });

  test("name the filters to reset only when a filter hides entries", async () => {
    const names = [
      "status",
      "owner",
      "usage",
      "tags",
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
