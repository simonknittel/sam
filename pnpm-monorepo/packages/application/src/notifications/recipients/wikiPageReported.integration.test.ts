import { prisma } from "@sam-monorepo/database";
import { beforeEach, describe, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { createCitizenWithPermissions } from "../../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../../test/database.js";
import { findWikiPageReportedRecipients } from "./wikiPageReported.js";

const PERMISSION_STRINGS = ["wiki;manage"];

const createReport = () =>
  prisma.wikiPageReport.create({
    data: {
      page: { create: { title: "Reported page", slug: "reported-page" } },
      message: "Test",
    },
  });

beforeEach(async () => {
  await truncateAllTables();
});

describe("findWikiPageReportedRecipients", () => {
  test("a citizen who can manage the wiki gets the notification, a citizen who can only read it does not", async () => {
    const moderator = await createCitizenWithPermissions(
      "moderator",
      PERMISSION_STRINGS,
    );
    await createCitizenWithPermissions("reader", ["wiki;read"]);
    const report = await createReport();
    const { context } = createTestApplicationContext();

    await expect(
      findWikiPageReportedRecipients(context, { reportId: report.id }),
    ).resolves.toEqual({
      report: {
        id: report.id,
        pageTitle: "Reported page",
        uploadFileName: null,
        reportedByName: null,
      },
      recipients: [{ citizenId: moderator.id }],
    });
  });

  test("names a deleted reporter with the label, not with the handle", async () => {
    await createCitizenWithPermissions("moderator", PERMISSION_STRINGS);
    const report = await prisma.wikiPageReport.create({
      data: {
        page: { create: { title: "Reported page", slug: "reported-page" } },
        message: "Test",
        createdBy: {
          create: { handle: "deleted-reporter", deletedAt: TEST_NOW },
        },
      },
    });
    const { context } = createTestApplicationContext();

    const result = await findWikiPageReportedRecipients(context, {
      reportId: report.id,
    });

    expect(result?.report.reportedByName).toBe("Gelöschter Citizen");
  });
});
