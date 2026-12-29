import type { ApplicationContext } from "@sam-monorepo/application";
import { readChangelogEntries } from "@sam-monorepo/changelog/node";
import {
  toChangelogEntrySources,
  toTrackedChangelogEntries,
} from "./mapChangelogEntries.js";

export interface ChangelogSourceOptions {
  /** The public address of the app, for the links of the entries */
  readonly baseUrl: URL;
}

/**
 * The entries of the package `changelog`, for a host without the Next.js app.
 * They change only with a deployment, thus they are read and resolved once.
 */
export const createChangelogSource = ({
  baseUrl,
}: ChangelogSourceOptions): NonNullable<ApplicationContext["changelog"]> => {
  const entries = readChangelogEntries();
  const sources = toChangelogEntrySources(entries, baseUrl);
  const trackedEntries = toTrackedChangelogEntries(entries);

  return {
    list: () => sources,
    listTrackedEntries: () => trackedEntries,
  };
};
