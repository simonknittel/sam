import type { SearchContent, SearchIndex } from "@sam-monorepo/application";
import * as z from "zod";
import {
  MeilisearchError,
  MeilisearchMethod,
  type MeilisearchClient,
} from "./createMeilisearchClient.js";
import {
  toContentDocument,
  toPassageDocuments,
  type MeilisearchDocument,
} from "./meilisearchDocuments.js";
import {
  CONTENT_INDEX_SETTINGS,
  getContentIndexName,
  getPassageIndexName,
  PASSAGE_INDEX_SETTINGS,
  type MeilisearchIndexOptions,
} from "./meilisearchIndexes.js";

/** Proxies in front of Meilisearch refuse a large body */
const MAXIMUM_BATCH_BYTES = 2_000_000;

/**
 * Web application firewalls refuse a JSON body with more than 1,000 values
 * (the default of ModSecurity and Coraza). The settings are far below it.
 */
const MAXIMUM_BATCH_VALUES = 900;

const DOCUMENTS_PER_PAGE = 5_000;

/** The index job runs every 5 minutes, thus one run reports each error */
const RECENT_ERROR_MILLISECONDS = 6 * 60 * 1_000;

const tasksSchema = z.object({
  results: z.array(
    z.object({
      enqueuedAt: z.coerce.date(),
      error: z.object({ code: z.string() }).nullish(),
    }),
  ),
});

const storedDocumentsSchema = z.object({
  total: z.number(),
  results: z.array(z.object({ id: z.string(), hash: z.string().optional() })),
});

/** An array counts as a value itself, because some firewalls count it */
const countValues = (value: unknown): number =>
  typeof value === "object" && value !== null
    ? Object.values(value).reduce<number>(
        (count, item) => count + countValues(item),
        1,
      )
    : 1;

export const splitIntoBatches = <Item extends MeilisearchDocument | string>(
  items: readonly Item[],
): Item[][] => {
  const batches: Item[][] = [];
  let currentBytes = Infinity;
  let currentValues = Infinity;

  for (const item of items) {
    const bytes = Buffer.byteLength(JSON.stringify(item));
    const values = countValues(item);
    if (
      currentBytes + bytes > MAXIMUM_BATCH_BYTES ||
      currentValues + values > MAXIMUM_BATCH_VALUES
    ) {
      batches.push([]);
      currentBytes = 0;
      currentValues = 0;
    }
    batches.at(-1)?.push(item);
    currentBytes += bytes;
    currentValues += values;
  }

  return batches;
};

/**
 * Needs an API key with the permissions `documents.add`, `documents.delete`,
 * `documents.get`, `indexes.create`, `settings.update` and `tasks.get`
 */
export const createMeilisearchSearchIndex = ({
  request,
  indexPrefix,
  isMeaningEnabled,
}: MeilisearchIndexOptions & {
  readonly request: MeilisearchClient;
}): SearchIndex => {
  const contentIndexName = getContentIndexName(indexPrefix);
  const passageIndexName = getPassageIndexName(indexPrefix);

  const findTasks = async (
    parameters: Readonly<Record<string, string>>,
  ): Promise<z.output<typeof tasksSchema>> => {
    const searchParameters = new URLSearchParams({
      ...parameters,
      indexUids: [contentIndexName, passageIndexName].join(","),
    });

    return tasksSchema.parse(
      await request(
        MeilisearchMethod.Get,
        `/tasks?${searchParameters.toString()}`,
      ),
    );
  };

  /** The hashes of the stored documents. Empty before the first run. */
  const loadStoredHashes = async (indexName: string) => {
    const hashes = new Map<string, string | undefined>();

    try {
      for (let offset = 0; ; offset += DOCUMENTS_PER_PAGE) {
        const { total, results } = storedDocumentsSchema.parse(
          await request(
            MeilisearchMethod.Post,
            `/indexes/${indexName}/documents/fetch`,
            { fields: ["id", "hash"], limit: DOCUMENTS_PER_PAGE, offset },
          ),
        );
        for (const { id, hash } of results) hashes.set(id, hash);

        if (offset + DOCUMENTS_PER_PAGE >= total) return hashes;
      }
    } catch (error) {
      if (error instanceof MeilisearchError && error.code === "index_not_found")
        return new Map<string, string | undefined>();

      throw error;
    }
  };

  const synchronizeIndex = async (
    indexName: string,
    settings: object,
    documents: readonly MeilisearchDocument[],
  ) => {
    const storedHashes = await loadStoredHashes(indexName);
    const documentIds = new Set(documents.map(({ id }) => id));
    const changedDocuments = documents.filter(
      ({ id, hash }) => storedHashes.get(id) !== hash,
    );
    const deletedIds = [...storedHashes.keys()].filter(
      (id) => !documentIds.has(id),
    );

    // Also makes the index. Meilisearch does nothing when they are the same.
    await request(
      MeilisearchMethod.Patch,
      `/indexes/${indexName}/settings`,
      settings,
    );
    for (const batch of splitIntoBatches(changedDocuments))
      await request(
        MeilisearchMethod.Put,
        `/indexes/${indexName}/documents?primaryKey=id`,
        batch,
      );
    for (const batch of splitIntoBatches(deletedIds))
      await request(
        MeilisearchMethod.Post,
        `/indexes/${indexName}/documents/delete-batch`,
        batch,
      );

    return {
      updatedCount: changedDocuments.length,
      deletedCount: deletedIds.length,
    };
  };

  return {
    getState: async () => {
      const [pendingTasks, failedTasks] = await Promise.all([
        findTasks({
          statuses: "enqueued,processing",
          // The oldest one
          reverse: "true",
          limit: "1",
        }),
        findTasks({
          statuses: "failed",
          afterFinishedAt: new Date(
            Date.now() - RECENT_ERROR_MILLISECONDS,
          ).toISOString(),
        }),
      ]);

      return {
        busySince: pendingTasks.results[0]?.enqueuedAt ?? null,
        // Not the messages: they can contain parts of the documents
        recentErrorCodes: [
          ...new Set(
            failedTasks.results.map(({ error }) => error?.code ?? "unknown"),
          ),
        ],
      };
    },

    synchronize: async (contents: readonly SearchContent[]) => {
      const results = [
        await synchronizeIndex(
          contentIndexName,
          CONTENT_INDEX_SETTINGS,
          contents.map(toContentDocument),
        ),
      ];
      if (isMeaningEnabled)
        results.push(
          await synchronizeIndex(
            passageIndexName,
            PASSAGE_INDEX_SETTINGS,
            contents.flatMap(toPassageDocuments),
          ),
        );

      return {
        updatedCount: results.reduce(
          (sum, result) => sum + result.updatedCount,
          0,
        ),
        deletedCount: results.reduce(
          (sum, result) => sum + result.deletedCount,
          0,
        ),
      };
    },
  };
};
