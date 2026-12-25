import { DEFAULT_SEARCH_INDEX_PREFIX } from "@sam-monorepo/domain";
import * as z from "zod";
import { applicationContextEnvironmentShape } from "../common/applicationContextEnvironment";
import { fetchParameters } from "../common/parameters";

const parameterMap = {
  DATABASE_URL: "/database/connection_string",
  MEILISEARCH_INDEX_KEY: "/meilisearch/index_key",
};

const environmentSchema = z.object({
  NODE_ENV: z.enum(["development", "production"]).default("development"),
  DATABASE_URL: z
    .url()
    .default("postgresql://postgres:admin@localhost:5432/db"),
  /** The content of SAM goes to this server */
  MEILISEARCH_URL: z.url({ protocol: /^https$/ }),
  /** An API key that can only write the search index */
  MEILISEARCH_INDEX_KEY: z.string().min(1),
  /** The same value as in the app */
  MEILISEARCH_INDEX_PREFIX: z
    .string()
    .regex(/^\w+$/)
    .default(DEFAULT_SEARCH_INDEX_PREFIX),
  ...applicationContextEnvironmentShape,
});

const setup = async () => {
  const parameters = await fetchParameters(parameterMap);

  // The database package reads its configuration from `process.env`
  process.env = {
    ...process.env,
    ...parameters,
  };

  return environmentSchema.parse(process.env);
};

export const env = await setup();
