import type { SearchContent } from "@sam-monorepo/application";
import {
  SEARCH_MARK_END,
  SEARCH_MARK_START,
  SearchContentStatus,
  SearchContentType,
} from "@sam-monorepo/domain";
import { describe, expect, test, vi } from "vitest";
import { MeilisearchMethod } from "./createMeilisearchClient.js";
import { createMeilisearchSearchEngine } from "./createMeilisearchSearchEngine.js";
import {
  createMeilisearchSearchIndex,
  splitIntoBatches,
} from "./createMeilisearchSearchIndex.js";
import {
  splitPassages,
  toContentDocument,
  toPassageDocuments,
} from "./meilisearchDocuments.js";
import { CONTENT_INDEX_SETTINGS } from "./meilisearchIndexes.js";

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
  status: null,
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
    expect(
      toContentDocument({ ...CONTENT, status: SearchContentStatus.Past }).hash,
    ).not.toBe(hash);
  });

  test("have no passages for a type without a meaning", () => {
    expect(toPassageDocuments({ ...CONTENT, hasMeaning: false })).toEqual([]);
  });
});

test("a batch has at most 900 values, and all documents are in a batch", () => {
  const document = toContentDocument({
    ...CONTENT,
    title: "Handelsroutenplanung",
  });
  const documents = Array.from({ length: 200 }, (_, index) => ({
    ...document,
    id: String(index),
  }));
  const valuesPerDocument = Object.values(document).flat().length;

  const batches = splitIntoBatches(documents);

  expect(batches.flat()).toEqual(documents);
  expect(
    Math.max(...batches.map((batch) => batch.length)) * valuesPerDocument,
  ).toBeLessThan(900);
  // The ids of deleted documents
  expect(
    splitIntoBatches(Array.from({ length: 1_200 }, String)).map(
      ({ length }) => length,
    ),
  ).toEqual([900, 300]);
});

test.each([
  {
    name: "are not sent again",
    storedDocuments: [{ id: "page" }],
    lastSettings: CONTENT_INDEX_SETTINGS,
    isSent: false,
  },
  {
    name: "are sent after a change",
    storedDocuments: [{ id: "page" }],
    lastSettings: { ...CONTENT_INDEX_SETTINGS, synonyms: {} },
    isSent: true,
  },
  {
    name: "are sent to a new index with the name of a deleted one",
    storedDocuments: [],
    lastSettings: CONTENT_INDEX_SETTINGS,
    isSent: true,
  },
])(
  "the settings of an index $name",
  async ({ storedDocuments, lastSettings, isSent }) => {
    const request = vi.fn(async (_method: MeilisearchMethod, path: string) =>
      path.startsWith("/tasks")
        ? { results: [{ enqueuedAt: "2026-12-26", details: lastSettings }] }
        : { total: storedDocuments.length, results: storedDocuments },
    );

    await createMeilisearchSearchIndex({
      request,
      indexPrefix: "sam",
      isMeaningEnabled: false,
    }).synchronize([CONTENT]);

    expect(
      request.mock.calls.some(([method]) => method === MeilisearchMethod.Patch),
    ).toBe(isSent);
  },
);

test("the language model gets no request while the search by meaning is off", async () => {
  const request = vi.fn(async () => ({ results: [{ hits: [] }] }));
  const isMeaningEnabled = vi.fn(async () => false);
  const engine = createMeilisearchSearchEngine({
    request,
    indexPrefix: "sam",
    isMeaningEnabled,
  });
  const searchRequest = {
    query: "suche",
    scope: { types: [], ids: ["page"], restrictedKeywordKinds: [] },
    limit: 5,
  };

  expect(await engine.findByMeaning(searchRequest)).toEqual([]);
  expect(request).not.toHaveBeenCalled();

  isMeaningEnabled.mockResolvedValue(true);
  await engine.findByMeaning(searchRequest);
  expect(request).toHaveBeenCalledOnce();
});

test.each([
  { name: "an empty scope", query: "suche", ids: [] },
  { name: "a query without a word", query: "-- %%", ids: ["event"] },
])(
  "$name finds nothing, because Meilisearch finds all for it",
  async ({ query, ids }) => {
    const request = vi.fn();
    const engine = createMeilisearchSearchEngine({
      request,
      indexPrefix: "sam",
      isMeaningEnabled: async () => true,
    });
    const searchRequest = {
      query,
      scope: { types: [], ids, restrictedKeywordKinds: [] },
      limit: 10,
    };

    expect(await engine.findExact(searchRequest)).toEqual([]);
    expect(
      await engine.findExactPage({ ...searchRequest, page: 1, pageSize: 25 }),
    ).toEqual({ hits: [], totalCount: 0 });
    expect(await engine.findByMeaning(searchRequest)).toEqual([]);
    expect(request).not.toHaveBeenCalled();
  },
);

test.each([
  {
    query: "schiffe",
    body: "Station[e]n für all[e] [Schiff][e]",
    preview: "Stationen für alle [Schiffe]",
  },
  { query: "Schiff KI", body: "Di[e] [KI]", preview: "Die [KI]" },
  { query: "schiffe", body: "[E]in[e] Station", preview: null },
])(
  "the preview for $query has no marks of word endings",
  async ({ query, body, preview }) => {
    const toMarks = (text: string) =>
      text.replaceAll("[", SEARCH_MARK_START).replaceAll("]", SEARCH_MARK_END);
    const engine = createMeilisearchSearchEngine({
      request: async () => ({
        hits: [
          {
            ...toContentDocument(CONTENT),
            _formatted: {
              title: CONTENT.title,
              keywords: [],
              tags: [],
              body: toMarks(body),
            },
          },
        ],
      }),
      indexPrefix: "sam",
      isMeaningEnabled: async () => false,
    });

    const [hit] = await engine.findExact({
      query,
      scope: { types: [], ids: ["page"], restrictedKeywordKinds: [] },
      limit: 10,
    });

    expect(hit?.preview).toBe(preview && toMarks(preview));
  },
);
