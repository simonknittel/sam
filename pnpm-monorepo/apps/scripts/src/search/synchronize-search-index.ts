/**
 * Fills the search index of a local stack from its database, like the Lambda
 * function `search-index` in production. With `--watch`, it repeats every 10
 * seconds. See docs/development/setup-local-machine.md#search-meilisearch.
 */
import { trace } from "@opentelemetry/api";
import {
  synchronizeSearchIndex,
  type SearchIndexJobContext,
} from "@sam-monorepo/application";
import { prisma } from "@sam-monorepo/database";
import { DEFAULT_SEARCH_INDEX_PREFIX } from "@sam-monorepo/domain";
import {
  createMeilisearchClient,
  createMeilisearchSearchIndex,
} from "@sam-monorepo/infrastructure";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";

const WATCH_INTERVAL_MILLISECONDS = 10_000;

const { values } = parseArgs({
  options: {
    watch: { type: "boolean", default: false },
    /** Also fills the index of the hits by meaning, with a language model */
    meaning: { type: "boolean", default: false },
  },
});

const context: SearchIndexJobContext = {
  prisma,
  now: () => new Date(),
  log: console,
  tracer: trace.getTracer("scripts"),
  searchIndex: createMeilisearchSearchIndex({
    request: createMeilisearchClient({
      url: process.env.MEILISEARCH_URL ?? "http://127.0.0.1:7700",
      // The local-only key of compose.yml
      apiKey:
        process.env.MEILISEARCH_INDEX_KEY ??
        "sam-insecure-meilisearch-master-key",
      requestTimeoutMilliseconds: 30_000,
    }),
    indexPrefix: DEFAULT_SEARCH_INDEX_PREFIX,
    isMeaningEnabled: values.meaning,
  }),
};

do {
  console.info(await synchronizeSearchIndex(context));
  if (values.watch) await sleep(WATCH_INTERVAL_MILLISECONDS);
} while (values.watch);

await prisma.$disconnect();
