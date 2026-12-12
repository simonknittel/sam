import { prisma } from "@sam-monorepo/database";
import { ConfirmationStatus } from "@sam-monorepo/database/browser";
import { ConfirmationValue } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import {
  countOpenDecisions,
  listOpenDecisions,
} from "../../test/openDecisions.js";
import { confirmCitizenLog } from "../spynet/confirmCitizenLog.js";
import { OpenDecisionKind } from "./openDecision.js";

beforeEach(async () => {
  await truncateAllTables();
});

test("a confirmer sees the open notes of the classifications that the confirmer can read and confirm, until the decision", async () => {
  const [reported, deleted, noteType, otherNoteType, level, confirmerUser] =
    await Promise.all([
      prisma.citizen.create({ data: { handle: "reported" } }),
      prisma.citizen.create({
        data: { handle: "deleted", deletedAt: TEST_NOW },
      }),
      prisma.noteType.create({ data: { name: "Verhalten" } }),
      prisma.noteType.create({ data: { name: "Geheim" } }),
      prisma.classificationLevel.create({ data: { name: "Intern" } }),
      // The decision names the user
      prisma.user.create({ data: {} }),
    ]);
  const note = (
    citizenId: string,
    noteTypeId: string,
    confirmed: ConfirmationStatus | null = null,
  ) => ({
    citizenId,
    type: "note",
    content: "Notiz",
    noteTypeId,
    classificationLevelId: level.id,
    confirmed,
    confirmedAt: confirmed && TEST_NOW,
  });
  const logs = await prisma.citizenLog.createManyAndReturn({
    data: [
      note(reported.id, noteType.id),
      // Decided
      note(reported.id, noteType.id, ConfirmationStatus.CONFIRMED),
      // Without a permission for the note type
      note(reported.id, otherNoteType.id),
      // The logs of a deleted citizen are read only
      note(deleted.id, noteType.id),
    ],
    select: { id: true, citizenId: true, noteTypeId: true, confirmed: true },
  });
  const openLog = logs.find(
    (log) =>
      log.citizenId === reported.id &&
      log.noteTypeId === noteType.id &&
      log.confirmed === null,
  );

  const classification = `noteTypeId=${noteType.id};classificationLevelId=${level.id};alsoUnconfirmed=true`;
  const { context } = createTestApplicationContext();
  const confirmerActor = createTestActor({
    userId: confirmerUser.id,
    permissionStrings: [
      "citizen;read",
      `note;read;${classification}`,
      `note;confirm;${classification}`,
    ],
  });
  const kind = OpenDecisionKind.SpynetNote;

  expect(await countOpenDecisions(context, confirmerActor, kind)).toBe(1);
  expect(await listOpenDecisions(context, confirmerActor, kind)).toEqual([
    expect.objectContaining({
      subjectId: reported.id,
      subjectName: "reported",
      count: 1,
    }),
  ]);

  // The notes page shows the control only with the note
  const withoutNoteReadActor = createTestActor({
    userId: confirmerUser.id,
    permissionStrings: ["citizen;read", `note;confirm;${classification}`],
  });
  expect(await countOpenDecisions(context, withoutNoteReadActor, kind)).toBe(0);
  expect(await listOpenDecisions(context, withoutNoteReadActor, kind)).toEqual(
    [],
  );

  await confirmCitizenLog(context, confirmerActor, {
    log_id: openLog!.id,
    confirmed: ConfirmationValue.Confirmed,
  });

  expect(await countOpenDecisions(context, confirmerActor, kind)).toBe(0);
  expect(await listOpenDecisions(context, confirmerActor, kind)).toEqual([]);
});
