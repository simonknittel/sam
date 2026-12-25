import type { SearchContent } from "@sam-monorepo/application";
import { SearchContentType } from "@sam-monorepo/domain";
import { describe, expect, test, vi } from "vitest";
import { createMeilisearchSearchEngine } from "./createMeilisearchSearchEngine.js";
import {
  splitPassages,
  toContentDocument,
  toPassageDocuments,
} from "./meilisearchDocuments.js";

const CONTENT: SearchContent = {
  type: SearchContentType.WikiPage,
  id: "page",
  title: "Straßenverkehr",
  keywords: [],
  tags: [],
  body: "Ein Text.",
  context: null,
  date: null,
  path: "/app/wiki/strassenverkehr-page",
  isCurrent: true,
  hasMeaning: true,
};

describe("splitPassages", () => {
  test("keeps the complete text in passages of the permitted length", () => {
    const sentence = "Der Konvoi startet am Tor und fliegt danach zum Mond.";
    const text = [
      ...Array.from({ length: 20 }, () => sentence),
      // A sentence and a word that are longer than a passage
      "Wort ".repeat(200).trim(),
      "x".repeat(1_000),
    ].join(" ");

    const passages = splitPassages(text);

    expect(passages.every(({ length }) => length <= 350)).toBe(true);
    expect(passages.join("").replaceAll(" ", "")).toBe(
      text.replaceAll(" ", ""),
    );
  });

  test("gives one empty passage for an item without a text", () => {
    expect(splitPassages("")).toEqual([""]);
  });
});

describe("documents", () => {
  test("have the endings of the names and the spellings with ss", () => {
    expect(toContentDocument(CONTENT)).toMatchObject({
      id: "wiki_page_page",
      endings: expect.arrayContaining(["verkehr"]),
      spellings: ["Strassenverkehr"],
    });
  });

  test("have a new hash only when the content changes", () => {
    const { hash } = toContentDocument(CONTENT);

    expect(toContentDocument({ ...CONTENT }).hash).toBe(hash);
    expect(toContentDocument({ ...CONTENT, isCurrent: false }).hash).not.toBe(
      hash,
    );
  });

  test("have no passages for a type without a meaning", () => {
    expect(toPassageDocuments({ ...CONTENT, hasMeaning: false })).toEqual([]);
  });
});

test("an empty scope finds nothing: without a filter, Meilisearch finds all", async () => {
  const request = vi.fn();
  const engine = createMeilisearchSearchEngine({
    request,
    indexPrefix: "sam",
    isMeaningEnabled: true,
  });
  const emptyRequest = {
    query: "suche",
    scope: { types: [], ids: [] },
    limit: 10,
  };

  expect(await engine.findExact(emptyRequest)).toEqual([]);
  expect(await engine.findByMeaning(emptyRequest)).toEqual([]);
  expect(request).not.toHaveBeenCalled();
});
