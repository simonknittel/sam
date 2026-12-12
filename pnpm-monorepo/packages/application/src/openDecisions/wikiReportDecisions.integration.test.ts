import { prisma } from "@sam-monorepo/database";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { resolveWikiPageReport } from "../wiki/resolveWikiPageReport.js";
import { OpenDecisionKind } from "./openDecision.js";
import {
  countOpenDecisions,
  listOpenDecisions,
} from "./openDecisionSources.js";

beforeEach(async () => {
  await truncateAllTables();
});

test("a wiki manager sees the open reports per page until they are resolved", async () => {
  const [manager, page] = await Promise.all([
    prisma.citizen.create({ data: { handle: "manager" } }),
    prisma.wikiPage.create({ data: { title: "Seite", slug: "seite" } }),
  ]);
  const reports = await prisma.wikiPageReport.createManyAndReturn({
    data: [
      { pageId: page.id, message: "Veraltet" },
      { pageId: page.id, message: "Falscher Link" },
    ],
    select: { id: true },
  });

  const { context } = createTestApplicationContext();
  const managerActor = createTestActor({
    userId: "manager-user",
    citizen: { id: manager.id, handle: manager.handle },
    permissionStrings: ["wiki;manage"],
  });
  const kind = OpenDecisionKind.WikiReport;

  expect(await countOpenDecisions(context, managerActor, kind)).toBe(2);
  expect(await listOpenDecisions(context, managerActor, kind)).toEqual([
    expect.objectContaining({
      kind,
      subjectId: page.id,
      subjectName: "Seite",
      count: 2,
    }),
  ]);

  const readerActor = createTestActor({
    userId: "reader-user",
    citizen: { id: manager.id, handle: manager.handle },
    permissionStrings: ["wiki;read"],
  });
  expect(await countOpenDecisions(context, readerActor, kind)).toBe(0);
  expect(await listOpenDecisions(context, readerActor, kind)).toEqual([]);

  for (const report of reports)
    await resolveWikiPageReport(context, managerActor, {
      report_id: report.id,
      resolution_comment: undefined,
    });

  expect(await countOpenDecisions(context, managerActor, kind)).toBe(0);
  expect(await listOpenDecisions(context, managerActor, kind)).toEqual([]);
});
