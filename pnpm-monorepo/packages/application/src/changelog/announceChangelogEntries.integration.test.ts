import { prisma } from "@sam-monorepo/database";
import { ChangelogEntryKind, NotificationKind } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import { createTestApplicationContext } from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import type { LiveChangelog, LiveChangelogEntry } from "../ports/changelog.js";
import { announceChangelogEntries } from "./announceChangelogEntries.js";

/** The last day without notifications */
const OLD_ENTRY: LiveChangelogEntry = {
  key: "2026-12-27-game-mfd-texte",
  date: "2026-12-27",
  title: "Texte im Game MFD",
  kind: ChangelogEntryKind.New,
  requiredPermissionString: null,
};

/** The first day with notifications */
const PUBLIC_ENTRY: LiveChangelogEntry = {
  key: "2026-12-28-schiffe-löschen",
  date: "2026-12-28",
  title: "Schiffe löschen",
  kind: ChangelogEntryKind.New,
  requiredPermissionString: null,
};

const RESTRICTED_ENTRY: LiveChangelogEntry = {
  key: "2027-01-11-meldungen",
  date: "2027-01-11",
  title: "Meldungen im Wiki",
  kind: ChangelogEntryKind.Change,
  requiredPermissionString: "wiki;manage",
};

const createLiveChangelog = (
  ...entries: readonly LiveChangelogEntry[]
): LiveChangelog => ({ listTrackedEntries: async () => entries });

const findAnnouncedKeys = async () =>
  (
    await prisma.announcedChangelogEntry.findMany({
      orderBy: { changelogEntryKey: "asc" },
    })
  ).map((entry) => entry.changelogEntryKey);

beforeEach(async () => {
  await truncateAllTables();
});

test("each new entry triggers one notification over overlapping and later runs, and an old entry none", async () => {
  const liveChangelog = createLiveChangelog(
    OLD_ENTRY,
    PUBLIC_ENTRY,
    RESTRICTED_ENTRY,
  );
  const runs = [
    createTestApplicationContext({ liveChangelog }),
    createTestApplicationContext({ liveChangelog }),
  ];

  await Promise.all(
    runs.map(({ context }) => announceChangelogEntries(context)),
  );
  const nextRun = createTestApplicationContext({ liveChangelog });
  await expect(announceChangelogEntries(nextRun.context)).resolves.toEqual({
    announcedEntryCount: 0,
    failedEntryCount: 0,
  });

  const notifications = [...runs, nextRun].flatMap((run) => run.notifications);
  expect(notifications).toHaveLength(2);
  expect(notifications).toEqual(
    expect.arrayContaining([
      {
        type: NotificationKind.ChangelogEntryPublished,
        payload: {
          changelogEntryKey: PUBLIC_ENTRY.key,
          title: PUBLIC_ENTRY.title,
          kind: PUBLIC_ENTRY.kind,
          date: PUBLIC_ENTRY.date,
          requiredPermissionString: null,
        },
      },
      {
        type: NotificationKind.ChangelogEntryPublished,
        payload: {
          changelogEntryKey: RESTRICTED_ENTRY.key,
          title: RESTRICTED_ENTRY.title,
          kind: RESTRICTED_ENTRY.kind,
          date: RESTRICTED_ENTRY.date,
          requiredPermissionString: "wiki;manage",
        },
      },
    ]),
  );
  expect(await findAnnouncedKeys()).toEqual([
    PUBLIC_ENTRY.key,
    RESTRICTED_ENTRY.key,
  ]);
});

test("the next run announces an entry whose trigger failed", async () => {
  const liveChangelog = createLiveChangelog(PUBLIC_ENTRY);
  const { context: failingContext } = createTestApplicationContext({
    liveChangelog,
    notifications: {
      trigger: async () => {
        throw new Error("EventBridge is not available");
      },
    },
  });

  await expect(announceChangelogEntries(failingContext)).resolves.toEqual({
    announcedEntryCount: 0,
    failedEntryCount: 1,
  });
  expect(await findAnnouncedKeys()).toEqual([]);

  const { context, notifications } = createTestApplicationContext({
    liveChangelog,
  });
  await announceChangelogEntries(context);

  expect(notifications).toHaveLength(1);
});
