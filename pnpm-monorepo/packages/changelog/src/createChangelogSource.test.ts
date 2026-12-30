import { expect, test } from "vitest";
import { createChangelogSource } from "./createChangelogSource.js";
import { readChangelogEntries } from "./readChangelogEntries.js";

test("lists the entry files of this package without relative links", () => {
  const source = createChangelogSource({
    entries: readChangelogEntries(),
    baseUrl: "https://sam.example.com",
  });

  const entries = source.list();

  expect(source.listTrackedEntries().length).toBeGreaterThan(0);
  expect(entries.length).toBeGreaterThan(source.listTrackedEntries().length);
  expect(
    entries.filter(({ markdown }) => /!\[|\]\(\.\.\/|\]\(\//.test(markdown)),
  ).toEqual([]);
});
