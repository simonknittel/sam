import { RestrictedKeywordKind } from "@sam-monorepo/domain";
import { CONTENT_SYNONYMS } from "./meilisearchSynonyms.js";

/** The search by meaning can be off, for example in the tests */
export interface MeilisearchIndexOptions {
  /** Several databases can share one server, each with its own prefix */
  readonly indexPrefix: string;
  /** Without it, no language model runs, and a search by meaning is empty */
  readonly isMeaningEnabled: boolean;
}

/** The full texts, for the exact search */
export const getContentIndexName = (indexPrefix: string) =>
  `${indexPrefix}_content`;

/**
 * The texts in short passages, for the search by meaning: the language model
 * reads only the start of a long text
 */
export const getPassageIndexName = (indexPrefix: string) =>
  `${indexPrefix}_passages`;

export const EMBEDDER_NAME = "local";

/**
 * - The ranking rule `is_current` puts the current items above the past ones
 *   when they match equally.
 * - The body has German word splitting. The names have no language, because a
 *   handle is not a German word.
 * - Each query must name the attributes that it searches
 *   (`attributesToSearchOn`): else it also finds the restricted keywords.
 * - Meilisearch keeps the value of a setting that is not here. To remove a
 *   setting, for example the synonyms, first send its empty value.
 */
export const CONTENT_INDEX_SETTINGS = {
  searchableAttributes: [
    "title",
    "keywords",
    "tags",
    "spellings",
    "endings",
    "body",
    ...Object.values(RestrictedKeywordKind),
  ],
  filterableAttributes: ["object_id", "type", "is_current"],
  sortableAttributes: ["is_current"],
  rankingRules: [
    "words",
    "typo",
    "attributeRank",
    "is_current:desc",
    "proximity",
    "wordPosition",
    "exactness",
  ],
  localizedAttributes: [{ attributePatterns: ["body"], locales: ["deu"] }],
  synonyms: CONTENT_SYNONYMS,
} as const;

/**
 * The model runs in Meilisearch, thus no text goes to a different service. A
 * change of the model or of the template calculates all passages again, which
 * takes many minutes. After a change of the model, also measure
 * `MINIMUM_MEANING_SCORE` again.
 */
export const PASSAGE_INDEX_SETTINGS = {
  searchableAttributes: ["title", "text"],
  filterableAttributes: ["object_id", "type"],
  distinctAttribute: "content_id",
  embedders: {
    [EMBEDDER_NAME]: {
      source: "huggingFace",
      model: "BAAI/bge-m3",
      revision: "5617a9f61b028005a4858fdac845db406aefb181",
      pooling: "useModel",
      documentTemplate: "{{doc.title}}: {{doc.text}}",
      documentTemplateMaxBytes: 500,
    },
  },
} as const;
