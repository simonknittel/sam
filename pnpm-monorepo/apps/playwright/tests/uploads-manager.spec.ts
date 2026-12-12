import type { Page } from "@playwright/test";
import { WikiPageUploadKind } from "@sam-monorepo/database/client";
import { WikiPageVisibilityChoice } from "@sam-monorepo/domain";
import path from "node:path";
import {
  createAppEvent,
  createCitizen,
  createRole,
  createUpload,
  createWikiPage,
  futureEvent,
  wikiDocument,
  wikiParagraph,
} from "../fixtures/factories";
import {
  clickUntilVisible,
  DELETED_TEXT,
  FORBIDDEN_ACTION_TEXT,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";
import {
  enterEditMode,
  expectPersisted,
  focusEditor,
  seedEditablePage,
} from "../fixtures/wiki-editor";
import { readStackState, s3BucketName } from "../setup/stack";

/** 64x48 PNG: the dimension probe stores these on the Upload row */
const imagePath = path.join(
  __dirname,
  "..",
  "fixtures",
  "assets",
  "upload.png",
);
const IMAGE_WIDTH = 64;
const IMAGE_HEIGHT = 48;

/**
 * The dimension probe runs after the assign response (next/server after())
 * and needs S3 round trips of its own.
 */
const PROBE_TIMEOUT = 20_000;

const mainContentText = (page: Page, text: string) =>
  page.locator("#main-content").getByText(text);

const objectUrl = (uploadId: string) => {
  const { s3Port } = readStackState();
  return `http://localhost:${s3Port}/${s3BucketName}/${uploadId}`;
};

const fetchObjectStatus = async (uploadId: string) =>
  (await fetch(objectUrl(uploadId), { signal: AbortSignal.timeout(5_000) }))
    .status;

const seedRoleIcon = async (
  prisma: Parameters<typeof createUpload>[0],
  author: Parameters<typeof createUpload>[1],
  roleId: string,
) => {
  const upload = await createUpload(prisma, author, {
    fileName: "upload.png",
    mimeType: "image/png",
  });
  await prisma.role.update({
    where: { id: roleId },
    data: { iconId: upload.id },
  });
  return upload;
};

test("a user's own uploads are listed with the place they are used", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, {
    handle: "bilderhochlader",
    permissionStrings: ["role;manage"],
  });
  const role = await createRole(prisma, { name: "Bildrolle" });
  const upload = await seedRoleIcon(prisma, citizen.entity, role.id);
  await signIn(citizen.user);

  await page.goto("/app/uploads");

  const row = page.getByRole("row").filter({ hasText: "upload.png" });
  await expect(row).toBeVisible();
  await expect(row.getByText("Rollen-Icon")).toBeVisible();

  await expect(row.getByRole("link", { name: "upload.png" })).toHaveAttribute(
    "href",
    objectUrl(upload.id),
  );

  const roleLink = row.getByRole("link", { name: "Bildrolle" });
  await expect(roleLink).toHaveAttribute("href", `/app/roles/${role.id}`);

  await expect(
    page.getByRole("columnheader", { name: "Hochgeladen von" }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Löschen" })).toHaveCount(0);
});

test("an event cover shows up as a usage of its upload", async ({
  page,
  prisma,
  signIn,
}) => {
  const organizer = await createCitizen(prisma, {
    handle: "event-organisator",
    permissionStrings: ["event;read"],
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Pitchfork",
    createdById: organizer.entity.id,
    ...futureEvent(),
  });
  const cover = await createUpload(prisma, organizer.entity, {
    fileName: "Titelbild Pitchfork.png",
    mimeType: "image/png",
    size: 4096,
  });
  await prisma.event.update({
    where: { id: event.id },
    data: { coverImageId: cover.id },
  });

  await signIn(organizer.user);
  await page.goto("/app/uploads");

  const row = page
    .getByRole("row")
    .filter({ hasText: "Titelbild Pitchfork.png" });
  await expect(row.getByText("Event-Titelbild")).toBeVisible();
  await expect(
    row.getByRole("link", { name: "Operation Pitchfork" }),
  ).toHaveAttribute("href", `/app/events/${event.id}`);
  await expect(row.getByText("Unbenutzt", { exact: true })).toHaveCount(0);
});

test("uploads of other users stay hidden without the permission", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, { handle: "ohne-einblick" });
  const stranger = await createCitizen(prisma, { handle: "fremder-lader" });
  await createUpload(prisma, stranger.entity, {
    fileName: "Fremdes Dokument.pdf",
    mimeType: "application/pdf",
    size: 2048,
  });

  await signIn(citizen.user);
  await page.goto("/app/uploads");

  await expect(
    mainContentText(page, "Du hast bisher keine Dateien hochgeladen."),
  ).toBeVisible();
  await expect(page.getByText("Fremdes Dokument.pdf")).toHaveCount(0);
});

test("a manager sees every upload with its author and can filter them", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "upload-verwalter",
    permissionStrings: ["upload;manage", "wiki;manage"],
  });
  const stranger = await createCitizen(prisma, { handle: "fremder-lader" });

  const wikiPage = await createWikiPage(prisma, {
    title: "Fremdseite",
    visibility: WikiPageVisibilityChoice.Public,
  });
  await createUpload(prisma, stranger.entity, {
    fileName: "Fremdes Dokument.pdf",
    mimeType: "application/pdf",
    size: 2048,
    wikiPageId: wikiPage.id,
  });
  await createUpload(prisma, stranger.entity, {
    fileName: "Verwaiste Notiz.txt",
    mimeType: "text/plain",
    size: 64,
  });

  await signIn(manager.user);
  await page.goto("/app/uploads");

  const usedRow = page
    .getByRole("row")
    .filter({ hasText: "Fremdes Dokument.pdf" });
  await expect(usedRow).toBeVisible();
  await expect(usedRow.getByText("fremder-lader")).toBeVisible();
  await expect(
    usedRow.getByRole("link", { name: "Fremdseite" }),
  ).toHaveAttribute("href", `/app/wiki/${wikiPage.id}/${wikiPage.slug}`);

  const unusedRow = page
    .getByRole("row")
    .filter({ hasText: "Verwaiste Notiz.txt" });
  await expect(unusedRow.getByText("Unbenutzt", { exact: true })).toBeVisible();

  await page.goto("/app/uploads?usage=unused");
  await expect(
    page.getByRole("row").filter({ hasText: "Verwaiste Notiz.txt" }),
  ).toBeVisible();
  await expect(
    page.getByRole("row").filter({ hasText: "Fremdes Dokument.pdf" }),
  ).toHaveCount(0);

  await page.goto("/app/uploads?q=Fremdes+Dokument");
  await expect(
    page.getByRole("row").filter({ hasText: "Fremdes Dokument.pdf" }),
  ).toBeVisible();
  await expect(
    page.getByRole("row").filter({ hasText: "Verwaiste Notiz.txt" }),
  ).toHaveCount(0);

  await page.goto(
    `/app/uploads?createdById=${stranger.entity.id}&usage=unused&q=Fremdes`,
  );
  await expect(
    mainContentText(page, "Keine Uploads für diese Filter."),
  ).toBeVisible();

  /** A citizen without uploads is no author to choose, thus the list ignores the value */
  await page.goto(`/app/uploads?createdById=${manager.entity.id}`);
  await expect(usedRow).toBeVisible();
  await expect(
    page.getByRole("row").filter({ hasText: "Verwaiste Notiz.txt" }),
  ).toBeVisible();
});

/**
 * The links of a page follow its stored content, and a snapshot keeps the
 * uploads of its restore point. The nightly cleanup and the "unused" filter
 * read the same links, thus the image stays until nothing uses it.
 */
test("an image removed from a page stays in use through the snapshot of the old content", async ({
  page,
  prisma,
  signIn,
}) => {
  const editor = await createCitizen(prisma, { handle: "bild-entferner" });
  const image = await createUpload(prisma, editor.entity, {
    fileName: "Altes Bild.png",
    mimeType: "image/png",
  });
  const wikiPage = await seedEditablePage(prisma, {
    title: "Bilderseite",
    content: wikiDocument(wikiParagraph("Einleitung."), {
      type: "image",
      attrs: { src: objectUrl(image.id) },
    }),
  });
  /** The link that the assign route writes right after the upload */
  await prisma.wikiPageUpload.create({
    data: {
      pageId: wikiPage.id,
      uploadId: image.id,
      kind: WikiPageUploadKind.IMAGE,
    },
  });
  const getPageLinks = () =>
    prisma.wikiPageUpload.findMany({
      where: { pageId: wikiPage.id },
      select: { uploadId: true, kind: true },
    });

  await signIn(editor.user);
  await page.goto(`/app/wiki/${wikiPage.id}/${wikiPage.slug}`);
  await enterEditMode(page);
  await focusEditor(page);

  await page.keyboard.press("End");
  await page.keyboard.type(" Neu.");
  await expectPersisted(prisma, wikiPage.id, "searchText").toContain(
    "Einleitung. Neu.",
  );
  expect(await getPageLinks()).toEqual([
    { uploadId: image.id, kind: WikiPageUploadKind.IMAGE },
  ]);

  /**
   * The store writes the content and the links in one transaction, thus
   * the links agree as soon as the content is stored
   */
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Ohne Bild.");
  await expectPersisted(prisma, wikiPage.id, "content").not.toContain(image.id);
  expect(await getPageLinks()).toEqual([]);

  expect(
    await prisma.wikiPageSnapshotUpload.count({
      where: { uploadId: image.id, snapshot: { pageId: wikiPage.id } },
    }),
  ).toBe(1);

  await page.goto("/app/uploads");
  const row = page.getByRole("row").filter({ hasText: "Altes Bild.png" });
  await expect(row.getByText("Wiki-Snapshot")).toBeVisible();
  await expect(row.getByRole("link", { name: "Bilderseite" })).toHaveAttribute(
    "href",
    `/app/wiki/${wikiPage.id}/snapshots`,
  );
  await expect(row.getByText("Wiki-Bild/-Anhang")).toHaveCount(0);
  await expect(row.getByText("Unbenutzt", { exact: true })).toHaveCount(0);

  await page.goto("/app/uploads?usage=unused");
  await expect(
    mainContentText(page, "Keine Uploads für diese Filter."),
  ).toBeVisible();
});

test("a manager uploads a role icon, which shows with its dimensions, and deletes it from the database and the bucket", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "upload-loescher",
    permissionStrings: ["upload;manage", "role;manage"],
  });
  const role = await createRole(prisma, { name: "Bildrolle" });
  await signIn(manager.user);

  await page.goto(`/app/roles/${role.id}`);
  await waitForAppShellHydration(page);
  await page.getByLabel("Icon", { exact: true }).setInputFiles(imagePath);
  await expect(page.getByText("Erfolgreich hochgeladen")).toBeVisible();

  await expect
    .poll(
      async () => {
        const stored = await prisma.role.findUniqueOrThrow({
          where: { id: role.id },
          select: { icon: { select: { width: true, height: true } } },
        });
        return stored.icon;
      },
      { timeout: PROBE_TIMEOUT },
    )
    .toEqual({ width: IMAGE_WIDTH, height: IMAGE_HEIGHT });

  const upload = await prisma.upload.findFirstOrThrow();
  const iconImage = page.locator(`img[src*="${upload.id}"]`).first();
  await expect(iconImage).toBeVisible();
  // The natural width stays 0 until the browser has loaded the image
  await expect(iconImage).not.toHaveJSProperty("naturalWidth", 0);
  expect(await fetchObjectStatus(upload.id)).toBe(200);

  await page.goto("/app/uploads");

  const row = page.getByRole("row").filter({ hasText: "upload.png" });
  await clickUntilVisible(
    row.getByRole("button", { name: '"upload.png" löschen' }),
    page.getByRole("alertdialog"),
  );

  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByText("Rollen-Icon:")).toBeVisible();
  await expect(dialog.getByText("Bildrolle")).toBeVisible();

  await dialog.getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByText(DELETED_TEXT)).toBeVisible();
  await expect(row).toHaveCount(0);

  await expect
    .poll(() => prisma.upload.count({ where: { id: upload.id } }))
    .toBe(0);

  const storedRole = await prisma.role.findUniqueOrThrow({
    where: { id: role.id },
  });
  expect(storedRole.iconId).toBeNull();

  expect(await fetchObjectStatus(upload.id)).toBe(404);

  await expect
    .poll(() =>
      prisma.auditEvent.findFirst({ where: { type: "UPLOAD_DELETED_V2" } }),
    )
    .not.toBeNull();
});

test("the server refuses a delete after the manager loses the permission, and the upload stays", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "ehemaliger-verwalter",
    permissionStrings: ["upload;manage"],
  });
  const upload = await createUpload(prisma, manager.entity, {
    fileName: "upload.png",
    mimeType: "image/png",
  });
  await signIn(manager.user);

  await page.goto("/app/uploads");
  const row = page.getByRole("row").filter({ hasText: "upload.png" });
  const dialog = page.getByRole("alertdialog");
  await clickUntilVisible(
    row.getByRole("button", { name: '"upload.png" löschen' }),
    dialog,
  );

  await prisma.permissionString.deleteMany({
    where: { roleId: manager.role.id, permissionString: "upload;manage" },
  });

  await dialog.getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByText(FORBIDDEN_ACTION_TEXT)).toBeVisible();
  await expect(row).toBeVisible();
  expect(await prisma.upload.count({ where: { id: upload.id } })).toBe(1);
});
