import type {
  LiveChangelog,
  TrackedChangelogEntry,
} from "@sam-monorepo/application";
import {
  ChangelogEntryKind,
  isCatalogPermissionString,
  transformPermissionSetToPermissionString,
} from "@sam-monorepo/domain";
import * as z from "zod";

/** The route of the app that answers with `createTrackedChangelogEntriesAnswer()` */
const TRACKED_CHANGELOG_ENTRIES_PATH = "/api/changelog/tracked-entries";

const MAXIMUM_ENTRY_COUNT = 10_000;

const trackedChangelogEntriesAnswerSchema = z.object({
  entries: z
    .array(
      z.object({
        key: z.string().min(1),
        date: z.iso.date(),
        title: z.string().min(1),
        kind: z.enum(ChangelogEntryKind),
        /**
         * Null for an entry for everybody. An answer without the key or with
         * an unknown permission is not valid: such an entry must not notify
         * everybody.
         */
        required_permission: z
          .string()
          .refine(
            isCatalogPermissionString,
            "The permission is not in the permission catalog",
          )
          .nullable(),
      }),
    )
    .max(MAXIMUM_ENTRY_COUNT),
});

type TrackedChangelogEntriesAnswer = z.output<
  typeof trackedChangelogEntriesAnswerSchema
>;

export const createTrackedChangelogEntriesAnswer = (
  entries: readonly TrackedChangelogEntry[],
): TrackedChangelogEntriesAnswer => ({
  entries: entries.map((entry) => ({
    key: entry.key,
    date: entry.date,
    title: entry.title,
    kind: entry.kind,
    required_permission: entry.requiresAuth
      ? transformPermissionSetToPermissionString(entry.requiresAuth)
      : null,
  })),
});

export interface LiveChangelogOptions {
  /** The base URL of the app */
  readonly baseUrl: string;
  readonly requestTimeoutMilliseconds: number;
}

export const createLiveChangelog = ({
  baseUrl,
  requestTimeoutMilliseconds,
}: LiveChangelogOptions): LiveChangelog => ({
  listTrackedEntries: async () => {
    const response = await fetch(
      new URL(TRACKED_CHANGELOG_ENTRIES_PATH, baseUrl),
      { signal: AbortSignal.timeout(requestTimeoutMilliseconds) },
    );
    if (!response.ok) {
      // The connection does not wait for a read of the body
      await response.body?.cancel();
      throw new Error(
        `The app answered with the status ${response.status} instead of its changelog entries`,
      );
    }

    const { entries } = trackedChangelogEntriesAnswerSchema.parse(
      await response.json(),
    );

    return entries.map(({ required_permission, ...entry }) => ({
      ...entry,
      requiredPermissionString: required_permission,
    }));
  },
});
