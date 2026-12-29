import { env } from "@/env";
import { getUnleashFlag } from "@/modules/common/utils/getUnleashFlag";
import { KillSwitchUnleashFlag } from "@sam-monorepo/domain";

/** With the kill switch of the language model (see docs/architecture/search.md) */
export const isSearchByMeaningEnabled = async () =>
  env.MEILISEARCH_DISABLE_MEANING !== "1" &&
  !(await getUnleashFlag(KillSwitchUnleashFlag.DisableSearchByMeaning));
