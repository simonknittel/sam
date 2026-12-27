import type {
  AppId,
  ChangelogEntryKind,
  PermissionSet,
} from "@sam-monorepo/domain";

export interface ChangelogEntrySource {
  readonly key: string;
  /** ISO date (`YYYY-MM-DD`) */
  readonly date: string;
  readonly title: string;
  readonly kind: ChangelogEntryKind;
  /** The apps that the entry is about */
  readonly apps: readonly AppId[];
  readonly isTracked: boolean;
  /** Null for all readers */
  readonly requiresAuth: {
    readonly resource: PermissionSet["resource"];
    readonly operation: PermissionSet["operation"];
  } | null;
  /** The text of the entry file, with absolute addresses */
  readonly markdown: string;
}

/**
 * A changelog entry that the app shows as new until the citizen marks it as
 * read. It is never new for a citizen who cannot read it.
 */
export type TrackedChangelogEntry = Pick<
  ChangelogEntrySource,
  "key" | "date" | "title" | "kind" | "requiresAuth"
>;

/**
 * The changelog entries of the host. The entries are Markdown files that the
 * Next.js app bundles, thus only the app has them.
 */
export interface ChangelogSource {
  readonly list: () => readonly ChangelogEntrySource[];
  /** Without the Markdown: the shell of the app reads it on each page */
  readonly listTrackedEntries: () => readonly TrackedChangelogEntry[];
}

export interface LiveChangelogEntry extends Pick<
  ChangelogEntrySource,
  "key" | "date" | "title" | "kind"
> {
  /** For example `wiki;manage`. Null for all readers. */
  readonly requiredPermissionString: string | null;
}

/**
 * The changelog of the app that is live, for a host without the entries. The
 * app and the Lambda functions deploy independently, thus only the live app
 * knows which entries its users can open.
 */
export interface LiveChangelog {
  /** Throws when the app cannot be reached or its answer is not valid */
  readonly listTrackedEntries: () => Promise<readonly LiveChangelogEntry[]>;
}
