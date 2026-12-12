import "server-only";

import { env } from "@/env";
import type { ChangelogEntrySource } from "@sam-monorepo/application";
import { CHANGELOG_ENTRIES } from "../generated/changelogEntries";
import { resolveChangelogMarkdown } from "./resolveChangelogMarkdown";

const resolveEntries = () => {
  const baseUrl = new URL(env.NEXT_PUBLIC_BASE_URL);

  return CHANGELOG_ENTRIES.map((entry): ChangelogEntrySource => ({
    key: entry.key,
    date: entry.date,
    title: entry.title,
    kind: entry.kind,
    apps: entry.apps,
    isTracked: entry.isTracked,
    requiresAuth: entry.requiresPermission
      ? {
          resource: entry.requiresPermission.resource,
          operation: entry.requiresPermission.action,
        }
      : null,
    markdown: resolveChangelogMarkdown(entry, baseUrl),
  }));
};

/** The entries change only with a deployment, thus they resolve once */
let entries: ChangelogEntrySource[] | undefined;

export const listChangelogEntriesAsMarkdown = () =>
  Promise.resolve((entries ??= resolveEntries()));
