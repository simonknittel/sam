import type { SearchContent } from "@sam-monorepo/application";
import { createHash } from "node:crypto";

/**
 * `documentTemplateMaxBytes` of the passage index is 500: the length leaves
 * room for the title and for the umlauts
 */
const MAXIMUM_PASSAGE_LENGTH = 350;

/** Shorter endings match too many words */
const MINIMUM_ENDING_LENGTH = 3;

export interface MeilisearchDocument {
  readonly id: string;
  /** Tells the index job which documents changed */
  readonly hash: string;
  readonly [field: string]: unknown;
}

const withHash = (
  document: Omit<MeilisearchDocument, "hash"> & { readonly id: string },
): MeilisearchDocument => ({
  ...document,
  hash: createHash("sha256")
    .update(JSON.stringify(document))
    .digest("base64url"),
});

export const splitWords = (text: string) =>
  text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * Meilisearch matches a word only from its start. Thus the names also have
 * their endings: "falke" finds "wanderfalke".
 */
const getWordEndings = (names: readonly string[]): string[] => [
  ...new Set(
    names
      .flatMap(splitWords)
      .flatMap((word) =>
        Array.from(
          { length: Math.max(0, word.length - MINIMUM_ENDING_LENGTH) },
          (_, index) => word.slice(index + 1),
        ),
      ),
  ),
];

/** For Meilisearch, "ß" and "ss" are different letters */
export const replaceSharpS = (text: string) => text.replaceAll("ß", "ss");

const getSpellings = (texts: readonly string[]): string[] => [
  ...new Set(
    texts
      .flatMap(splitWords)
      .filter((word) => word.includes("ß"))
      .map(replaceSharpS),
  ),
];

/** Splits after the sentences. Splits a longer sentence between two words. */
export const splitPassages = (text: string): string[] => {
  const longestPart = new RegExp(
    `[\\s\\S]{1,${MAXIMUM_PASSAGE_LENGTH}}(?:\\s|$)|[\\s\\S]{1,${MAXIMUM_PASSAGE_LENGTH}}`,
    "g",
  );
  const parts = text
    .split(/(?<=[.!?\n])\s+/)
    .flatMap((sentence) => sentence.match(longestPart) ?? [])
    .map((part) => part.trim())
    .filter(Boolean);

  const passages: string[] = [];
  for (const part of parts) {
    const current = passages.at(-1);
    if (
      current !== undefined &&
      current.length + part.length < MAXIMUM_PASSAGE_LENGTH
    )
      passages[passages.length - 1] = `${current} ${part}`;
    else passages.push(part);
  }

  // An item without a text still has its title
  return passages.length > 0 ? passages : [""];
};

const toCommonFields = (content: SearchContent) => ({
  object_id: content.id,
  type: content.type,
  title: content.title,
  context: content.context,
  date: content.date?.toISOString() ?? null,
  path: content.path,
  status: content.status,
  // Meilisearch sorts numbers
  is_current: content.status === null ? 1 : 0,
});

const toContentDocumentId = (content: SearchContent) =>
  `${content.type}_${content.id}`;

export const toContentDocument = (
  content: SearchContent,
): MeilisearchDocument =>
  withHash({
    ...toCommonFields(content),
    id: toContentDocumentId(content),
    keywords: content.keywords,
    // Not in `endings`, which all actors search
    ...content.restrictedKeywords,
    tags: content.tags,
    spellings: getSpellings([content.title, content.body]),
    endings: getWordEndings([content.title, ...content.keywords]),
    body: content.body,
  });

export const toPassageDocuments = (
  content: SearchContent,
): MeilisearchDocument[] =>
  content.hasMeaning
    ? splitPassages(content.body).map((text, index) =>
        withHash({
          ...toCommonFields(content),
          id: `${toContentDocumentId(content)}_${index}`,
          content_id: toContentDocumentId(content),
          text,
        }),
      )
    : [];
