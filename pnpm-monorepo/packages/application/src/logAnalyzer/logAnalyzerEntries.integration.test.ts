import { beforeEach, expect, test } from "vitest";
import { createTestApplicationContext } from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import {
  createCitizenActor,
  createLogEntryRow,
  ONE_HOUR_AGO,
} from "../../test/remoteControlProgram.js";
import { ForbiddenError } from "../errors.js";
import {
  FeedEntryReadMode,
  readFeedEntriesInputSchema,
} from "../remoteControlProgram/index.js";
import {
  listLogAnalyzerSharingOwners,
  readLogAnalyzerEntries,
  renewLogAnalyzerWatchLease,
} from "./logAnalyzerEntries.js";

beforeEach(async () => {
  await truncateAllTables();
});

test("the Log Analyzer checks its own permission before the Remote Control Program", async () => {
  const viewer = await createCitizenActor("viewer");
  const withoutLogAnalyzerRead = await createCitizenActor("withoutRead", [
    "login;manage",
    "remoteControlProgram;use",
  ]);
  await createLogEntryRow(viewer.citizen!.id, ONE_HOUR_AGO);
  const { context } = createTestApplicationContext();
  const snapshotInput = readFeedEntriesInputSchema.parse({
    mode: FeedEntryReadMode.Snapshot,
  });
  const leaseInput = {
    consumer_id: crypto.randomUUID(),
    owner_citizen_ids: [],
  };

  const snapshot = await readLogAnalyzerEntries(context, viewer, snapshotInput);
  expect(snapshot.entries).toHaveLength(1);

  const permissionMissing = new ForbiddenError(
    "The permission logAnalyzer;read is missing",
  );
  await expect(
    readLogAnalyzerEntries(context, withoutLogAnalyzerRead, snapshotInput),
  ).rejects.toThrow(permissionMissing);
  await expect(
    listLogAnalyzerSharingOwners(context, withoutLogAnalyzerRead),
  ).rejects.toThrow(permissionMissing);
  await expect(
    renewLogAnalyzerWatchLease(context, withoutLogAnalyzerRead, leaseInput),
  ).rejects.toThrow(permissionMissing);
});
