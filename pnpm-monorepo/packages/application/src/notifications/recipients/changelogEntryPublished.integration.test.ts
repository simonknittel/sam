import { prisma } from "@sam-monorepo/database";
import { ChangelogEntryKind, NotificationKind } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import { createTestApplicationContext } from "../../../test/applicationContext.js";
import {
  CLEARED_USER,
  createCitizenWithPermissions,
} from "../../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../../test/database.js";
import { findNotificationDrafts } from "../notificationRecipients.js";

const ENTRY = {
  changelogEntryKey: "2027-01-10-schiffe-löschen",
  title: "Schiffe löschen",
  kind: ChangelogEntryKind.New,
  date: "2027-01-10",
};

/** Through the registry, thus the test covers the way of the permission */
const findReceiverIds = async (requiredPermissionString: string | null) => {
  const { context } = createTestApplicationContext();
  const drafts = await findNotificationDrafts(
    context,
    NotificationKind.ChangelogEntryPublished,
    { ...ENTRY, requiredPermissionString },
  );

  return drafts.map((draft) => draft.receiverId).toSorted();
};

beforeEach(async () => {
  await truncateAllTables();
});

test("an entry notifies only the citizens with its permission who have not read it", async () => {
  const createCitizen = (
    handle: string,
    permissionStrings: readonly string[],
  ) =>
    createCitizenWithPermissions(handle, permissionStrings, [], CLEARED_USER);
  const manager = await createCitizen("manager", [
    "login;manage",
    "wiki;manage",
  ]);
  const member = await createCitizen("member", ["login;manage"]);
  const reader = await createCitizen("reader", ["login;manage", "wiki;manage"]);
  await prisma.readMarker.createMany({
    data: [
      { citizenId: reader.id, changelogEntryKey: ENTRY.changelogEntryKey },
      { citizenId: member.id, changelogEntryKey: "2027-01-09-flotte" },
    ],
  });

  expect(await findReceiverIds(null)).toEqual(
    [manager.id, member.id].toSorted(),
  );
  expect(await findReceiverIds("wiki;manage")).toEqual([manager.id]);
});

test("an entry from before the day of the email confirmation does not notify", async () => {
  const createConfirmedCitizen = (handle: string, emailVerified: string) =>
    createCitizenWithPermissions(handle, ["login;manage"], [], {
      user: { create: { emailVerified: new Date(emailVerified) } },
    });
  // The last and the first second of the days in Europe/Berlin
  const sameDay = await createConfirmedCitizen(
    "same-day",
    "2027-01-10T22:59:59.000Z",
  );
  await createConfirmedCitizen("next-day", "2027-01-10T23:00:00.000Z");

  expect(await findReceiverIds(null)).toEqual([sameDay.id]);
});
