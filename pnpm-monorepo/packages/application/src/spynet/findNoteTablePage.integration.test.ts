import { prisma } from "@sam-monorepo/database";
import { ConfirmationStatus } from "@sam-monorepo/database/browser";
import { CitizenLogTableSort } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import {
  findNoteTableFilterOptions,
  findNoteTablePage,
} from "./findNoteTablePage.js";

const PAGE_PERMISSIONS = ["citizen;read", "spynetNotes;read"];

const NO_FILTERS = {
  noteTypeIds: [],
  classificationLevelIds: [],
  confirmationValues: [],
};

beforeEach(async () => {
  await truncateAllTables();
  await prisma.citizen.create({ data: { id: "citizen", handle: "citizen" } });
  await prisma.noteType.create({ data: { id: "note-type", name: "Notiz" } });
  await prisma.classificationLevel.createMany({
    data: [
      { id: "open", name: "Offen" },
      { id: "secret", name: "Geheim" },
    ],
  });
  await prisma.citizenLog.createMany({
    data: ["open", "secret"].map((classificationLevelId) => ({
      id: classificationLevelId,
      type: "note",
      citizenId: "citizen",
      noteTypeId: "note-type",
      classificationLevelId,
      content: "Text",
      confirmed: ConfirmationStatus.CONFIRMED,
      confirmedAt: TEST_NOW,
    })),
  });
});

test.each([
  { name: "no note permission", permissionStrings: [], ids: [] },
  {
    name: "a permission for one classification level",
    permissionStrings: [
      "note;read;noteTypeId=note-type;classificationLevelId=open",
    ],
    ids: ["open"],
  },
])(
  "shows only the readable notes: $name",
  async ({ permissionStrings, ids }) => {
    const { context } = createTestApplicationContext();
    const actor = createTestActor({
      userId: "user",
      permissionStrings: [...PAGE_PERMISSIONS, ...permissionStrings],
    });

    const { rows } = await findNoteTablePage(
      context,
      actor,
      { filters: NO_FILTERS, sort: CitizenLogTableSort.CreatedAtDescending },
      { pageSize: 10 },
    );
    const { classificationLevelIds } = await findNoteTableFilterOptions(
      context,
      actor,
    );

    expect(rows.map(({ id }) => id)).toEqual(ids);
    expect(classificationLevelIds).toEqual(ids);
  },
);
