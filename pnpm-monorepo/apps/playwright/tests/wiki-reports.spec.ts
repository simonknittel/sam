import { WikiPageVisibilityChoice } from "@sam-monorepo/domain";
import { expectAuditEvents } from "../fixtures/audit";
import {
  createCitizen,
  createUpload,
  createWikiPage,
  wikiDocument,
  wikiParagraph,
} from "../fixtures/factories";
import {
  clickUntilVisible,
  modal,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

test("a reader reports a page and its attachment, an admin resolves both", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "wiki-verwalter",
    permissionStrings: ["wiki;manage"],
  });
  const reader = await createCitizen(prisma, { handle: "wiki-leser" });

  const wikiPage = await createWikiPage(prisma, {
    title: "Fragwürdige Seite",
    visibility: WikiPageVisibilityChoice.Public,
    content: wikiDocument(wikiParagraph("Steht so nicht mehr im Handbuch.")),
  });
  const attachment = await createUpload(prisma, reader.entity, {
    fileName: "Anhang.pdf",
    mimeType: "application/pdf",
    wikiPageId: wikiPage.id,
  });
  /** The card only renders for an attachment the content actually embeds */
  await prisma.wikiPage.update({
    where: { id: wikiPage.id },
    data: {
      content: {
        type: "doc",
        content: [
          {
            type: "wikiAttachment",
            attrs: {
              uploadId: attachment.id,
              fileName: "Anhang.pdf",
              mimeType: "application/pdf",
            },
          },
        ],
      },
    },
  });

  await signIn(reader.user);
  await page.goto(`/app/wiki/${wikiPage.id}/${wikiPage.slug}`);

  const pageReportDialog = modal(page, "Seite melden");
  await clickUntilVisible(
    page.getByRole("button", { name: "Seite melden" }),
    pageReportDialog,
  );
  await pageReportDialog.getByLabel("Grund").fill("Inhalt ist veraltet");
  await pageReportDialog.getByRole("button", { name: "Melden" }).click();
  await expect(pageReportDialog).toHaveCount(0);

  const attachmentReportDialog = modal(page, "Dateianhang melden");
  await clickUntilVisible(
    page.getByRole("button", { name: "Dateianhang melden" }),
    attachmentReportDialog,
  );
  await attachmentReportDialog
    .getByLabel("Grund")
    .fill("Datei gehört hier nicht hin");
  await attachmentReportDialog.getByRole("button", { name: "Melden" }).click();
  await expect(attachmentReportDialog).toHaveCount(0);

  const reports = await prisma.wikiPageReport.findMany({
    where: { pageId: wikiPage.id },
    orderBy: { createdAt: "asc" },
  });
  expect(reports).toHaveLength(2);
  expect(reports[0]).toMatchObject({
    message: "Inhalt ist veraltet",
    createdById: reader.entity.id,
    uploadId: null,
    resolvedAt: null,
  });
  expect(reports[1]).toMatchObject({
    message: "Datei gehört hier nicht hin",
    uploadId: attachment.id,
    uploadFileName: "Anhang.pdf",
    resolvedAt: null,
  });

  await switchUser(admin.user);
  await page.goto("/app/wiki/reports");

  for (const report of reports) {
    await expect(
      page.getByRole("row").filter({ hasText: report.message }),
    ).toBeVisible();
  }

  for (const report of reports) {
    await page.goto(`/app/wiki/reports/${report.id}`);
    await expect(page.getByText("Offen")).toBeVisible();
    await waitForAppShellHydration(page);

    await page
      .getByLabel("Kommentar (optional)")
      .fill(`Erledigt: ${report.message}`);
    await page
      .getByRole("button", { name: "Als bearbeitet markieren" })
      .click();

    await expect(page.getByText("Bearbeitet", { exact: true })).toBeVisible();
  }

  const resolved = await prisma.wikiPageReport.findMany({
    where: { pageId: wikiPage.id },
    orderBy: { createdAt: "asc" },
  });
  for (const report of resolved) {
    expect(report.resolvedAt).not.toBeNull();
    expect(report.resolvedById).toBe(admin.entity.id);
    expect(report.resolutionComment).toBe(`Erledigt: ${report.message}`);
  }

  await page.goto("/app/wiki/reports");
  await expect(
    page.getByText("Noch keine Meldungen.").filter({ visible: true }),
  ).toBeVisible();
  await page.goto("/app/wiki/reports?status=resolved");
  await expect(
    page.getByRole("row").filter({ hasText: "Inhalt ist veraltet" }),
  ).toBeVisible();

  await expectAuditEvents(prisma, [
    "WIKI_PAGE_REPORTED",
    "WIKI_PAGE_REPORT_RESOLVED",
  ]);
});

test("a report that a different manager resolved first shows the resolution", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "wiki-verwalter",
    permissionStrings: ["wiki;manage"],
  });
  const otherAdmin = await createCitizen(prisma, {
    handle: "zweiter-verwalter",
    permissionStrings: ["wiki;manage"],
  });
  const reader = await createCitizen(prisma, { handle: "wiki-leser" });
  const wikiPage = await createWikiPage(prisma, {
    title: "Fragwürdige Seite",
    visibility: WikiPageVisibilityChoice.Public,
  });
  const report = await prisma.wikiPageReport.create({
    data: {
      pageId: wikiPage.id,
      message: "Inhalt ist veraltet",
      createdById: reader.entity.id,
    },
  });
  await signIn(admin.user);

  await page.goto(`/app/wiki/reports/${report.id}`);
  await expect(page.getByText("Offen")).toBeVisible();
  /** Before hydration, the form would submit with a full page load */
  await waitForAppShellHydration(page);

  await prisma.wikiPageReport.update({
    where: { id: report.id },
    data: { resolvedAt: new Date(), resolvedById: otherAdmin.entity.id },
  });

  await page.getByRole("button", { name: "Als bearbeitet markieren" }).click();
  await expect(
    page.getByText("Diese Meldung wurde bereits bearbeitet."),
  ).toBeVisible();
  await expect(page.getByText("Bearbeitet", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "zweiter-verwalter" }),
  ).toBeVisible();

  const unchanged = await prisma.wikiPageReport.findUniqueOrThrow({
    where: { id: report.id },
  });
  expect(unchanged.resolvedById).toBe(otherAdmin.entity.id);
});
