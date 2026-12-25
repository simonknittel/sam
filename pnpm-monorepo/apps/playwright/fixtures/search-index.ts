import { trace } from "@opentelemetry/api";
import { expect } from "@playwright/test";
import {
  synchronizeSearchIndex,
  type SearchIndexJobContext,
} from "@sam-monorepo/application";
import type { PrismaClient } from "@sam-monorepo/database/client";
import {
  createMeilisearchClient,
  createMeilisearchSearchIndex,
} from "@sam-monorepo/infrastructure";
import {
  meilisearchIndexPrefix,
  meilisearchMasterKey,
  meilisearchUrl,
  type StackState,
} from "../setup/stack";

interface CreateSearchIndexSynchronizerOptions {
  readonly prisma: PrismaClient;
  readonly state: Pick<StackState, "meilisearchPort">;
  readonly workerIndex: number;
}

/**
 * Runs the job of the Lambda function `search-index` for the database of the
 * worker. The function resolves when a search finds the changes.
 */
export const createSearchIndexSynchronizer = ({
  prisma,
  state,
  workerIndex,
}: CreateSearchIndexSynchronizerOptions) => {
  const searchIndex = createMeilisearchSearchIndex({
    request: createMeilisearchClient({
      url: meilisearchUrl(state),
      apiKey: meilisearchMasterKey,
      requestTimeoutMilliseconds: 30_000,
    }),
    indexPrefix: meilisearchIndexPrefix(workerIndex),
    isMeaningEnabled: false,
  });

  const waitUntilIdle = () =>
    expect
      .poll(async () => (await searchIndex.getState()).busySince, {
        intervals: [50, 100, 250],
        timeout: 20_000,
      })
      .toBeNull();

  return async () => {
    await waitUntilIdle();
    await synchronizeSearchIndex({
      // The app's client also leaves out large columns by default. The job
      // names each column that it reads.
      prisma: prisma as unknown as SearchIndexJobContext["prisma"],
      now: () => new Date(),
      log: console,
      tracer: trace.getTracer("playwright"),
      searchIndex,
    });
    await waitUntilIdle();
  };
};
