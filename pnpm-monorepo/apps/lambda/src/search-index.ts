import { env } from "./search-index/setup"; // must be first

import { synchronizeSearchIndex } from "@sam-monorepo/application";
import {
  createMeilisearchClient,
  createMeilisearchSearchIndex,
} from "@sam-monorepo/infrastructure";
import type { ScheduledHandler } from "aws-lambda";
import { createApplicationContext } from "./common/createApplicationContext";
import { createJobFactory } from "./common/createJob";
import { runJobsInIsolation } from "./common/runJobsInIsolation";

const context = createApplicationContext({
  source: "search-index",
  baseUrl: env.BASE_URL,
  publicUploadBaseUrl: env.PUBLIC_UPLOAD_BASE_URL,
  searchIndex: createMeilisearchSearchIndex({
    request: createMeilisearchClient({
      url: env.MEILISEARCH_URL,
      apiKey: env.MEILISEARCH_INDEX_KEY,
      // Meilisearch only queues the documents of a request
      requestTimeoutMilliseconds: 30_000,
    }),
    indexPrefix: env.MEILISEARCH_INDEX_PREFIX,
    isMeaningEnabled: true,
  }),
});

const createJob = createJobFactory(context);

export const handler: ScheduledHandler = async () =>
  runJobsInIsolation({
    synchronizeSearchIndex: createJob(synchronizeSearchIndex),
  });
