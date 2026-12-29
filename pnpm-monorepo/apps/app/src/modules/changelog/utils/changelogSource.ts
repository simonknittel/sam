import { env } from "@/env";
import { createChangelogSource } from "@sam-monorepo/changelog";
import { CHANGELOG_ENTRIES } from "../changelogEntries";

export const changelogSource = createChangelogSource({
  entries: CHANGELOG_ENTRIES,
  baseUrl: env.APP_BASE_URL,
});
