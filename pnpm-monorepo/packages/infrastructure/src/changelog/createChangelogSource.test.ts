import { expect, test } from "vitest";
import { createChangelogSource } from "./createChangelogSource.js";

test("reads the entry files of the changelog package", () => {
  const source = createChangelogSource({
    baseUrl: new URL("https://sam.example.com"),
  });

  const entries = source.list();

  expect(source.listTrackedEntries().length).toBeGreaterThan(0);
  expect(entries.length).toBeGreaterThan(source.listTrackedEntries().length);
  expect(
    entries.filter(({ markdown }) => /!\[|\]\(\.\.\/|\]\(\//.test(markdown)),
  ).toEqual([]);
});
