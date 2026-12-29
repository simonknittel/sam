import "server-only";

import { env } from "@/env";
import type { ChangelogEntrySource } from "@sam-monorepo/application";
import { toChangelogEntrySources } from "@sam-monorepo/infrastructure";
import { CHANGELOG_ENTRIES } from "../changelogEntries";

/** The entries change only with a deployment, thus they resolve once */
let entries: readonly ChangelogEntrySource[] | undefined;

export const listChangelogEntriesAsMarkdown = () =>
  (entries ??= toChangelogEntrySources(
    CHANGELOG_ENTRIES,
    new URL(env.APP_BASE_URL),
  ));
