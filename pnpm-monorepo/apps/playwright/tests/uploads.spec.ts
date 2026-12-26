import type { Route } from "@playwright/test";
import { WikiPageUploadKind } from "@sam-monorepo/database/client";
import path from "node:path";
import { openCreateEventForm } from "../fixtures/app-create-menu";
import { createCitizen, createUserWithoutCitizen } from "../fixtures/factories";
import {
  fillUntilValue,
  modal,
  openFormSection,
  toggleLabel,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";
import {
  enterEditMode,
  expectPersisted,
  focusEditor,
  seedEditablePage,
} from "../fixtures/wiki-editor";

/** 64x48 PNG — the dimension probe persists these on the Upload row. */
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

test("an image uploaded to a wiki page is stored, displayed and persisted", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "wiki-manager",
    permissionStrings: ["wiki;manage"],
  });
  const wikiPage = await seedEditablePage(prisma, { title: "Bilderseite" });
  await signIn(manager.user);

  await page.goto(`/app/wiki/${wikiPage.id}/${wikiPage.slug}`);
  await enterEditMode(page);
  await focusEditor(page);

  const fileChooserPromise = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: "Bild einfügen", exact: true })
    .click();
  const fileChooser = await fileChooserPromise;
  await fileChooser.setFiles(imagePath);

  await expect(page.getByText('"upload.png" wurde eingefügt.')).toBeVisible();

  const upload = await prisma.upload.findFirstOrThrow({
    select: {
      id: true,
      createdById: true,
      wikiPageLinks: { select: { pageId: true, kind: true } },
    },
  });
  expect(upload.createdById).toBe(manager.entity.id);
  expect(upload.wikiPageLinks).toEqual([
    { pageId: wikiPage.id, kind: WikiPageUploadKind.IMAGE },
  ]);

  const editorImage = page.locator(
    `.tiptap[contenteditable="true"] img[src*="${upload.id}"]`,
  );
  await expect(editorImage).toBeVisible();
  await expect(editorImage).not.toHaveJSProperty("naturalWidth", 0);

  await expect
    .poll(
      async () => {
        const stored = await prisma.upload.findUniqueOrThrow({
          where: { id: upload.id },
          select: { width: true, height: true },
        });
        return { width: stored.width, height: stored.height };
      },
      { timeout: PROBE_TIMEOUT },
    )
    .toEqual({ width: IMAGE_WIDTH, height: IMAGE_HEIGHT });

  await expectPersisted(prisma, wikiPage.id, "content").toContain(upload.id);

  await page.reload();
  const readViewImage = page.locator(`article img[src*="${upload.id}"]`);
  await expect(readViewImage).toBeVisible();
  await expect(readViewImage).not.toHaveJSProperty("naturalWidth", 0);
});

test("an SVG uploaded to a wiki page becomes an image or an attachment, as the picker selects", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "wiki-svg-manager",
    permissionStrings: ["wiki;manage"],
  });
  const wikiPage = await seedEditablePage(prisma, { title: "Logoseite" });
  await signIn(manager.user);

  await page.goto(`/app/wiki/${wikiPage.id}/${wikiPage.slug}`);
  await enterEditMode(page);
  await focusEditor(page);

  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="48"><rect width="64" height="48" fill="red"/></svg>',
  );
  const pickSvg = async (buttonName: string, fileName: string) => {
    const fileChooserPromise = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: buttonName, exact: true }).click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles({
      name: fileName,
      mimeType: "image/svg+xml",
      buffer: svg,
    });
    await expect(
      page.getByText(`"${fileName}" wurde eingefügt.`),
    ).toBeVisible();
  };

  await pickSvg("Bild einfügen", "bild.svg");
  await pickSvg("Dateianhang einfügen", "anhang.svg");

  expect(
    await prisma.upload.findMany({
      select: {
        fileName: true,
        mimeType: true,
        wikiPageLinks: { select: { kind: true } },
      },
      orderBy: { fileName: "asc" },
    }),
  ).toEqual([
    {
      fileName: "anhang.svg",
      mimeType: "image/svg+xml",
      wikiPageLinks: [{ kind: WikiPageUploadKind.ATTACHMENT }],
    },
    {
      fileName: "bild.svg",
      mimeType: "image/svg+xml",
      wikiPageLinks: [{ kind: WikiPageUploadKind.IMAGE }],
    },
  ]);
});

test("the cover field of a new event cancels a running upload, removes a cover and saves the new one", async ({
  page,
  prisma,
  signIn,
}) => {
  const creator = await createCitizen(prisma, {
    handle: "titelbild-ersteller",
    permissionStrings: ["event;read", "event;create"],
  });
  await signIn(creator.user);
  await page.goto("/app/events");
  await openCreateEventForm(page);

  const createDialog = modal(page, "Neues Event");
  await fillUntilValue(
    createDialog.getByLabel("Titel", { exact: true }),
    "Operation Titelbild",
  );
  await fillUntilValue(createDialog.getByLabel("Start"), "2999-03-05T20:00");
  await fillUntilValue(createDialog.getByLabel("Ende"), "2999-03-05T22:00");

  const coverInput = createDialog.getByLabel("Titelbild", { exact: true });
  const cancelButton = createDialog.getByRole("button", {
    name: "Abbrechen",
    exact: true,
  });
  const removeButton = createDialog.getByRole("button", {
    name: "Titelbild entfernen",
  });

  /** The registration of the upload waits until the test cancels it */
  const heldRequests: Route[] = [];
  await page.route("**/api/upload", (route) => {
    heldRequests.push(route);
  });
  await coverInput.focus();
  await coverInput.setInputFiles(imagePath);
  /** The focus of the keyboard moves to the control that replaces the input */
  await expect(cancelButton).toBeFocused();
  await cancelButton.click();
  await expect(coverInput).toBeFocused();
  // Else the end of the interception can send a request that the browser
  // has not cancelled yet
  await Promise.all(heldRequests.map((route) => route.abort()));
  await page.unroute("**/api/upload");

  await coverInput.setInputFiles(imagePath);
  await removeButton.click();
  await coverInput.setInputFiles(imagePath);
  await expect(removeButton).toBeVisible();

  // A new event goes to Discord by default; this one stays in the app
  await openFormSection(createDialog, "Discord");
  await toggleLabel(page, /^Auf Discord veröffentlichen$/).click();
  await createDialog.getByRole("button", { name: "Speichern" }).click();
  await expect(page).toHaveURL(/\/app\/events\/[a-z0-9]+$/);

  const uploads = await prisma.upload.findMany({
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  expect(uploads).toHaveLength(2);
  const event = await prisma.event.findFirstOrThrow({
    where: { name: "Operation Titelbild" },
  });
  expect(event.coverImageId).toBe(uploads[1]!.id);
});

test("a user without a citizen cannot upload, also in admin mode", async ({
  page,
  prisma,
  signIn,
  enableAdminMode,
}) => {
  const user = await createUserWithoutCitizen(prisma, {
    name: "ohne-citizen",
    admin: true,
  });
  await signIn(user);
  await enableAdminMode();

  const response = await page.request.post("/api/upload", {
    data: { fileName: "upload.png", mimeType: "image/png", size: 1024 },
  });

  expect(response.status()).toBe(403);
  expect(await prisma.upload.count()).toBe(0);
});
