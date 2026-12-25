import { env } from "@/env";
import { getUnleashFlag } from "@/modules/common/utils/getUnleashFlag";
import { UNLEASH_FLAG } from "@/modules/common/utils/UNLEASH_FLAG";

/** With the kill switch of the language model (see docs/architecture/search.md) */
export const isSearchByMeaningEnabled = async () =>
  env.MEILISEARCH_DISABLE_MEANING !== "1" &&
  !(await getUnleashFlag(UNLEASH_FLAG.DisableSearchByMeaning));
