import { expect, test } from "vitest";
import { slugifyWikiPageTitle } from "./slug.js";

test("the slug of a wiki page title ends without the dash that the length cap leaves, and an empty title gives a dash", () => {
  /** The cap at 64 characters cuts the slug directly after the dash */
  expect(slugifyWikiPageTitle(`${"a".repeat(63)} ${"b".repeat(10)}`)).toBe(
    "a".repeat(63),
  );
  expect(slugifyWikiPageTitle("")).toBe("-");
});
