import type {
  SearchEngine,
  SearchEngineHit,
  SearchEngineRequest,
  SearchEngineScope,
} from "@sam-monorepo/application";
import {
  RestrictedKeywordKind,
  SEARCH_MARK_END,
  SEARCH_MARK_START,
  SearchContentStatus,
  SearchContentType,
} from "@sam-monorepo/domain";
import * as z from "zod";
import {
  MeilisearchMethod,
  type MeilisearchClient,
} from "./createMeilisearchClient.js";
import { replaceSharpS, splitWords } from "./meilisearchDocuments.js";
import {
  EMBEDDER_NAME,
  getContentIndexName,
  getPassageIndexName,
  type MeilisearchIndexOptions,
} from "./meilisearchIndexes.js";

/**
 * The lowest score of a hit by meaning. Measured with `bge-m3`: at this value,
 * almost no search without a sense has hits, and most sensible searches do.
 */
const MINIMUM_MEANING_SCORE = 0.76;

/** The words of the preview */
const PREVIEW_LENGTH = 25;
const LONG_PREVIEW_LENGTH = 60;

/**
 * A match in a name counts more than a match in a text, and a past or closed
 * item counts less than a current one
 */
const NAME_WEIGHT = 1;
const BODY_WEIGHT = 0.8;
const PAST_WEIGHT = 0.7;

const commonHitShape = {
  object_id: z.string(),
  type: z.enum(SearchContentType),
  title: z.string(),
  context: z.string().nullable(),
  date: z.coerce.date().nullable(),
  // A hit is a link, thus the path must stay on SAM
  path: z.string().startsWith("/app/"),
  status: z.enum(SearchContentStatus).nullable(),
};

const COMMON_ATTRIBUTES = Object.keys(commonHitShape);

/** Missing for the other types and without the kind in the scope */
const restrictedKeywordsSchema = z.array(z.string()).default([]);

const exactAnswerSchema = z.object({
  hits: z.array(
    z.object({
      ...commonHitShape,
      _formatted: z.object({
        title: z.string(),
        keywords: z.array(z.string()),
        [RestrictedKeywordKind.DiscordId]: restrictedKeywordsSchema,
        [RestrictedKeywordKind.TeamspeakId]: restrictedKeywordsSchema,
        tags: z.array(z.string()),
        body: z.string(),
      }),
    }),
  ),
});

const exactPageAnswerSchema = exactAnswerSchema.extend({
  totalHits: z.int().min(0),
});

const meaningAnswerSchema = z.object({
  results: z
    .array(
      z.object({
        hits: z.array(z.object({ ...commonHitShape, text: z.string() })),
      }),
    )
    .length(1),
});

type CommonHit = z.output<z.ZodObject<typeof commonHitShape>>;

const toCommonFields = (hit: CommonHit) => ({
  type: hit.type,
  id: hit.object_id,
  title: hit.title,
  context: hit.context,
  date: hit.date,
  path: hit.path,
  status: hit.status,
});

const toFilter = ({ types, ids }: SearchEngineScope) =>
  [
    types.length > 0 ? `type IN [${types.join(", ")}]` : null,
    ids.length > 0 ? `object_id IN [${ids.join(", ")}]` : null,
  ]
    .filter((condition) => condition !== null)
    .join(" OR ");

/**
 * Meilisearch ignores an empty filter, and finds all items without a filter.
 * It also finds all items for a query without a word, for example "--".
 */
const canFindNothing = ({
  query,
  scope,
}: Pick<SearchEngineRequest, "query" | "scope">) =>
  (scope.types.length === 0 && scope.ids.length === 0) ||
  !/[\p{L}\p{N}]/u.test(query);

const MARKED_PART = new RegExp(
  `${SEARCH_MARK_START}(.*?)${SEARCH_MARK_END}`,
  "gsu",
);

/** A shorter mark is a word ending, unless the query has such a short word */
const MINIMUM_MARK_LENGTH = 3;

/**
 * Meilisearch splits German words and marks each part by itself. A search for
 * "schiffe" thus also marks each "e" at the start of a different part, for
 * example in "Station|en".
 */
const cleanMarks = (text: string, query: string) => {
  const minimumLength = Math.min(
    MINIMUM_MARK_LENGTH,
    ...splitWords(query).map(({ length }) => length),
  );

  return text
    .replaceAll(`${SEARCH_MARK_END}${SEARCH_MARK_START}`, "")
    .replaceAll(MARKED_PART, (markedPart, part: string) =>
      part.length < minimumLength ? part : markedPart,
    );
};

const hasMark = (text: string) => text.includes(SEARCH_MARK_START);

const removeMarks = (text: string) =>
  text.replaceAll(SEARCH_MARK_START, "").replaceAll(SEARCH_MARK_END, "");

/**
 * Meilisearch marks a match only at the start of a word. A match through the
 * endings (see `getWordEndings()`) gets its mark here.
 */
const markWordParts = (text: string, query: string) => {
  if (hasMark(text)) return text;

  const lowerCaseText = text.toLowerCase();
  // The indexes are correct only when each letter keeps its length
  if (lowerCaseText.length !== text.length) return text;

  for (const word of query.toLowerCase().split(/\s+/).filter(Boolean)) {
    const start = lowerCaseText.indexOf(word);
    if (start === -1) continue;

    const end = start + word.length;
    return `${text.slice(0, start)}${SEARCH_MARK_START}${text.slice(start, end)}${SEARCH_MARK_END}${text.slice(end)}`;
  }

  return text;
};

interface ExactSearchOptions extends Pick<
  SearchEngineRequest,
  "query" | "scope"
> {
  readonly indexPrefix: string;
  readonly previewLength: number;
}

/**
 * Meilisearch merges the hits of the queries, and an item that several queries
 * find is one hit
 */
const createExactQueries = ({
  query,
  scope,
  indexPrefix,
  previewLength,
}: ExactSearchOptions) => {
  const filter = toFilter(scope);
  const sharedQuery = {
    indexUid: getContentIndexName(indexPrefix),
    q: replaceSharpS(query),
    attributesToRetrieve: COMMON_ATTRIBUTES,
    attributesToHighlight: [
      "title",
      "keywords",
      "tags",
      "body",
      ...scope.restrictedKeywordKinds,
    ],
    highlightPreTag: SEARCH_MARK_START,
    highlightPostTag: SEARCH_MARK_END,
    attributesToCrop: ["body"],
    cropLength: previewLength,
  };

  return [true, false].flatMap((isCurrent) => {
    const currentFilter = [filter, `is_current = ${isCurrent ? 1 : 0}`];
    const currentWeight = isCurrent ? 1 : PAST_WEIGHT;

    return [
      {
        ...sharedQuery,
        filter: currentFilter,
        attributesToSearchOn: [
          "title",
          "keywords",
          "tags",
          "spellings",
          "endings",
          ...scope.restrictedKeywordKinds,
        ],
        federationOptions: { weight: NAME_WEIGHT * currentWeight },
      },
      {
        ...sharedQuery,
        filter: currentFilter,
        attributesToSearchOn: ["body"],
        locales: ["deu"],
        federationOptions: { weight: BODY_WEIGHT * currentWeight },
      },
    ];
  });
};

/** The preview is the text around the first match, or the start of the text */
const toExactHit = (
  {
    _formatted: formatted,
    ...hit
  }: z.output<typeof exactAnswerSchema>["hits"][number],
  query: string,
): SearchEngineHit => ({
  ...toCommonFields(hit),
  markedTitle: markWordParts(cleanMarks(formatted.title, query), query),
  matchedKeywords: [
    ...formatted.keywords.map((keyword) => markWordParts(keyword, query)),
    ...Object.values(RestrictedKeywordKind).flatMap((kind) => formatted[kind]),
  ]
    .filter(hasMark)
    .map(removeMarks),
  matchedTags: formatted.tags.filter(hasMark).map(removeMarks),
  preview: cleanMarks(formatted.body, query) || null,
});

/** Finds only with an API key that has the permission `search` */
export const createMeilisearchSearchEngine = ({
  request,
  indexPrefix,
  isMeaningEnabled,
}: Pick<MeilisearchIndexOptions, "indexPrefix"> & {
  readonly request: MeilisearchClient;
  /** Before each search by meaning, thus a feature flag can turn it off */
  readonly isMeaningEnabled: () => Promise<boolean>;
}): SearchEngine => ({
  findExact: async (searchRequest) => {
    if (canFindNothing(searchRequest)) return [];

    const { query, scope, limit } = searchRequest;
    const answer = exactAnswerSchema.parse(
      await request(MeilisearchMethod.Post, "/multi-search", {
        federation: { limit },
        queries: createExactQueries({
          query,
          scope,
          indexPrefix,
          previewLength: PREVIEW_LENGTH,
        }),
      }),
    );

    return answer.hits.map((answerHit) => {
      const hit = toExactHit(answerHit, query);

      return {
        ...hit,
        preview: hit.preview && hasMark(hit.preview) ? hit.preview : null,
      };
    });
  },

  findExactPage: async (searchRequest) => {
    if (canFindNothing(searchRequest)) return { hits: [], totalCount: 0 };

    const { query, scope, page, pageSize } = searchRequest;
    const answer = exactPageAnswerSchema.parse(
      await request(MeilisearchMethod.Post, "/multi-search", {
        // With `limit` and `offset`, the total is only an estimate
        federation: { page, hitsPerPage: pageSize },
        queries: createExactQueries({
          query,
          scope,
          indexPrefix,
          previewLength: LONG_PREVIEW_LENGTH,
        }),
      }),
    );

    return {
      hits: answer.hits.map((hit) => toExactHit(hit, query)),
      totalCount: answer.totalHits,
    };
  },

  findByMeaning: async (searchRequest) => {
    if (canFindNothing(searchRequest) || !(await isMeaningEnabled())) return [];

    const { query, scope, limit } = searchRequest;
    const answer = meaningAnswerSchema.parse(
      await request(MeilisearchMethod.Post, "/multi-search", {
        queries: [
          {
            indexUid: getPassageIndexName(indexPrefix),
            q: query,
            filter: toFilter(scope),
            limit,
            hybrid: { embedder: EMBEDDER_NAME, semanticRatio: 1 },
            rankingScoreThreshold: MINIMUM_MEANING_SCORE,
            attributesToRetrieve: [...COMMON_ATTRIBUTES, "text"],
          },
        ],
      }),
    );

    return (answer.results[0]?.hits ?? [])
      .toSorted(
        (first, second) =>
          Number(second.status === null) - Number(first.status === null),
      )
      .map(({ text, ...hit }) => ({
        ...toCommonFields(hit),
        markedTitle: hit.title,
        matchedKeywords: [],
        matchedTags: [],
        preview: text || null,
      }));
  },
});
